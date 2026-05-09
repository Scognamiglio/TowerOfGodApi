import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Guild } from './schemas/guild.schema';
import { User } from '../auth/schemas/user.schema';

@Injectable()
export class GuildsService {
    constructor(
        @InjectModel(Guild.name) private guildModel: Model<Guild>,
        @InjectModel(User.name) private userModel: Model<User>,
    ) {}

    private async getVerifiedGuild(targetId: string, actorId: string, mustBeLeader = false) {
        const targetUser = await this.userModel.findById(targetId);
        if (!targetUser || !targetUser.guild) {
            throw new BadRequestException("La cible n'appartient à aucune guilde.");
        }

        const guild = await this.guildModel.findById(targetUser.guild);
        if (!guild) throw new BadRequestException("Guilde introuvable.");

        const isLeader = guild.leader.toString() === actorId;
        const isAdmin = guild.admins?.some(a => a.toString() === actorId);

        if (mustBeLeader && !isLeader) {
            throw new UnauthorizedException("Seul le leader de CETTE guilde peut faire ça.");
        }

        if (!isLeader && !isAdmin) {
            throw new UnauthorizedException("Vous n'avez aucun droit de gestion sur la guilde de cette personne.");
        }

        return guild;
    }

    async createGuild(name: string, userIdFromToken: string, leaderId?: string) {
        const finalLeaderId = leaderId || userIdFromToken;
        const leaderObjectId = new Types.ObjectId(finalLeaderId);

        const targetUser = await this.userModel.findById(leaderObjectId);

        if (!targetUser) {
            throw new BadRequestException("L'utilisateur désigné comme leader n'existe pas.");
        }

        if (targetUser.guild) {
            throw new BadRequestException("Ce leader appartient déjà à une famille/guilde.");
        }

        const newGuild = new this.guildModel({
            name: name,
            leader: leaderObjectId,
            admins: [leaderObjectId],
        });
        const savedGuild = await newGuild.save();

        await this.userModel.findByIdAndUpdate(leaderObjectId, {
            guild: savedGuild._id,
            role: 'headFamily',
            guildRank: 'leader'
        });

        return savedGuild;
    }

    async getMembers(userId: string) {
        const user = await this.userModel.findById(userId);
        
        if (!user || !user.guild) {
            throw new BadRequestException("Vous n'appartenez à aucune guilde.");
        }

        const guild = await this.guildModel
            .findById(user.guild)
            .populate('members', 'pseudo role guildRank createdAt')
            .populate('leader', 'pseudo');

        if (!guild) {
            throw new BadRequestException("Guilde introuvable.");
        }

        return {
            guildName: guild.name,
            members: guild.members,
            totalMembers: guild.members.length
        };
    }

    async findAll(page: number = 1, limit: number = 10) {
        const skip = (page - 1) * limit;

        const [data, total] = await Promise.all([
            this.guildModel
                .find()
                .select('name _id')
                .populate('leader', 'pseudo')
                .skip(skip)
                .limit(limit)
                .exec(),
            this.guildModel.countDocuments(),
        ]);

        return {
            data,
            total,
            page,
            lastPage: Math.ceil(total / limit),
        };
    }

    async searchByName(name: string, page: number = 1, limit: number = 10) {
        const skip = (page - 1) * limit;
        const filter = { name: new RegExp(name, 'i') };

        const [data, total] = await Promise.all([
            this.guildModel
                .find(filter)
                .populate('leader', 'pseudo')
                .select('name _id')
                .skip(skip)
                .limit(limit)
                .exec(),
            this.guildModel.countDocuments(filter),
        ]);

        return {
            data,
            total,
            page,
            lastPage: Math.ceil(total / limit),
        };
    }

    async getPendingRequests(userId: string) {
        const guild = await this.guildModel.findOne({
            $or: [
                { leader: new Types.ObjectId(userId) },
                { admins: new Types.ObjectId(userId) }
            ]
        }).populate('pendingRequests', 'pseudo _id');

        if (!guild) {
            throw new UnauthorizedException("Vous n'êtes ni admin ni leader d'une guilde.");
        }

        return {
            guildName: guild.name,
            requests: guild.pendingRequests
        };
    }

async requestToJoin(guildId: string, userId: string) {
    const userObjectId = new Types.ObjectId(userId);

    const user = await this.userModel.findById(userId);
    if (!user) throw new BadRequestException('Utilisateur introuvable');
    if (user.guild) throw new BadRequestException('Vous avez déjà une guilde');


    const cleanup = await this.guildModel.updateMany(
        { pendingRequests: userObjectId },
        { $pull: { pendingRequests: userObjectId } }
    );

    console.log(`Nettoyage terminé. Documents modifiés : ${cleanup.modifiedCount}`);

    const updatedGuild = await this.guildModel.findByIdAndUpdate(
        guildId,
        { $addToSet: { pendingRequests: userObjectId } },
        { new: true }
    );

    if (!updatedGuild) throw new BadRequestException('Guilde introuvable');

    return { message: 'Demande envoyée' };
}

    async leaveGuild(userId: string) {
        const user = await this.userModel.findById(userId);
        
        if (!user || !user.guild) throw new BadRequestException('Aucune guilde à quitter');
        
        const guild = await this.guildModel.findById(user.guild);
        if (!guild) throw new BadRequestException('Guilde introuvable');

        if (guild.leader.toString() === userId) {
            throw new BadRequestException('Un leader ne peut pas quitter. Transférez le lead d’abord.');
        }

        await this.guildModel.findByIdAndUpdate(user.guild, {
            $pull: { members: user._id, admins: user._id }
        });
        
        await this.userModel.findByIdAndUpdate(userId, { guild: null, role: 'regular', guildRank: 'none' });
        return { message: 'Guilde quittée' };
    }

    async acceptMember(targetId: string, actorId: string) {
        const guild = await this.guildModel.findOne({
            $or: [{ leader: new Types.ObjectId(actorId) }, { admins: new Types.ObjectId(actorId) }]
        });

        if (!guild) throw new UnauthorizedException("Droits de gestion insuffisants.");

        const isPending = guild.pendingRequests.some(id => id.toString() === targetId);
        if (!isPending) throw new BadRequestException("Ce joueur n'a pas postulé.");

        await this.guildModel.findByIdAndUpdate(guild._id, {
            $pull: { pendingRequests: new Types.ObjectId(targetId) },
            $addToSet: { members: new Types.ObjectId(targetId) }
        });

        await this.userModel.findByIdAndUpdate(targetId, {
            guild: guild._id,
            role: 'regular',
            guildRank: 'member'
        });

        return { message: `Joueur accepté dans ${guild.name}` };
    }

    async changeRole(targetId: string, role: 'admin' | 'member', actorId: string) {
        const guild = await this.getVerifiedGuild(targetId, actorId, true);

        if (role === 'admin') {
            await this.guildModel.findByIdAndUpdate(guild._id, { $addToSet: { admins: new Types.ObjectId(targetId) } });
            await this.userModel.findByIdAndUpdate(targetId, { guildRank: 'admin' });
        } else {
            await this.guildModel.findByIdAndUpdate(guild._id, { $pull: { admins: new Types.ObjectId(targetId) } });
            await this.userModel.findByIdAndUpdate(targetId, { guildRank: 'member' });
        }
        return { message: `Rang de ${targetId} mis à jour : ${role}` };
    }

    async transferLead(newLeaderId: string, actorId: string) {
        const guild = await this.getVerifiedGuild(newLeaderId, actorId, true);

        await this.userModel.findByIdAndUpdate(actorId, { role: 'regular', guildRank: 'member' });
        await this.userModel.findByIdAndUpdate(newLeaderId, { role: 'headFamily', guildRank: 'leader' });
        
        await this.guildModel.findByIdAndUpdate(guild._id, { 
            leader: new Types.ObjectId(newLeaderId),
            $pull: { admins: new Types.ObjectId(newLeaderId) } 
        });
        
        return { message: 'Leadership transféré avec succès.' };
    }

    async excludeMember(targetId: string, actorId: string) {
        const guild = await this.getVerifiedGuild(targetId, actorId, false);

        if (targetId === guild.leader.toString()) {
            throw new BadRequestException("Impossible d'exclure le leader.");
        }

        const targetIsAdmin = guild.admins?.some(a => a.toString() === targetId);
        const actorIsLeader = guild.leader.toString() === actorId;
        
        if (targetIsAdmin && !actorIsLeader) {
            throw new UnauthorizedException("Un admin ne peut pas exclure un autre admin.");
        }

        await this.guildModel.findByIdAndUpdate(guild._id, {
            $pull: { members: new Types.ObjectId(targetId), admins: new Types.ObjectId(targetId) }
        });

        await this.userModel.findByIdAndUpdate(targetId, { guild: null, role: 'regular', guildRank: 'none' });
        
        return { message: 'Joueur exclu de la guilde.' };
    }
}