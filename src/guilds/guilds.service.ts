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
    ) { }

    private async getVerifiedGuild(targetId: string, actorId: string, mustBeLeader = false) {
        const targetUser = await this.userModel.findById(targetId);
        if (!targetUser || !targetUser.guild) {
            throw new BadRequestException("TARGET_NOT_IN_GUILD");
        }

        const guild = await this.guildModel.findById(targetUser.guild);
        if (!guild) throw new BadRequestException("GUILD_NOT_FOUND");

        const isLeader = guild.leader.toString() === actorId;
        const actorUser = await this.userModel.findById(actorId);
        const isAdmin = actorUser?.guild?.toString() === guild._id.toString() && actorUser?.guildRank === 'admin';

        if (mustBeLeader && !isLeader) {
            throw new UnauthorizedException("ONLY_LEADER_CAN_DO_THIS");
        }

        if (!isLeader && !isAdmin) {
            throw new UnauthorizedException("NOT_ENOUGH_RIGHTS");
        }

        return guild;
    }

    async createGuild(name: string, userIdFromToken: string, leaderId?: string) {
        const finalLeaderId = leaderId || userIdFromToken;
        const leaderObjectId = new Types.ObjectId(finalLeaderId);

        const targetUser = await this.userModel.findById(leaderObjectId);

        if (!targetUser) {
            throw new BadRequestException("LEADER_NOT_FOUND");
        }

        if (targetUser.guild) {
            throw new BadRequestException("LEADER_ALREADY_IN_GUILD");
        }

        const newGuild = new this.guildModel({
            name: name,
            leader: leaderObjectId,
            members: [leaderObjectId],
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
            throw new BadRequestException("USER_NOT_IN_GUILD");
        }

        const guild = await this.guildModel
            .findById(user.guild)
            .populate('members', 'pseudo role guildRank createdAt')
            .populate('leader', 'pseudo');

        if (!guild) {
            throw new BadRequestException("GUILD_NOT_FOUND");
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
        const user = await this.userModel.findById(userId);
        if (!user || !user.guild || (user.guildRank !== 'leader' && user.guildRank !== 'admin')) {
            throw new UnauthorizedException("NOT_ENOUGH_RIGHTS");
        }

        const guild = await this.guildModel.findById(user.guild).populate('pendingRequests', 'pseudo _id');

        if (!guild) {
            throw new UnauthorizedException("NOT_ENOUGH_RIGHTS");
        }

        return {
            guildName: guild.name,
            requests: guild.pendingRequests
        };
    }

    async requestToJoin(guildId: string, userId: string) {
        const userObjectId = new Types.ObjectId(userId);

        const user = await this.userModel.findById(userId);
        if (!user) throw new BadRequestException('USER_NOT_FOUND');
        if (user.guild) throw new BadRequestException('USER_ALREADY_IN_GUILD');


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

        if (!updatedGuild) throw new BadRequestException('GUILD_NOT_FOUND');

        return { message: 'REQUEST_SENT' };
    }

    async leaveGuild(userId: string) {
        const user = await this.userModel.findById(userId);

        if (!user || !user.guild) throw new BadRequestException('NO_GUILD_TO_LEAVE');

        const guild = await this.guildModel.findById(user.guild);
        if (!guild) throw new BadRequestException('GUILD_NOT_FOUND');

        if (guild.leader.toString() === userId) {
            throw new BadRequestException('LEADER_CANNOT_LEAVE');
        }

        await this.guildModel.findByIdAndUpdate(user.guild, {
            $pull: { members: user._id }
        });

        await this.userModel.findByIdAndUpdate(userId, { guild: null, role: 'regular', guildRank: 'none' });
        return { message: 'GUILD_LEFT' };
    }

    async acceptMember(targetId: string, act: string, actorId: string) {
        const actor = await this.userModel.findById(actorId);
        if (!actor || !actor.guild || (actor.guildRank !== 'leader' && actor.guildRank !== 'admin')) {
            throw new UnauthorizedException("NOT_ENOUGH_RIGHTS");
        }

        const guild = await this.guildModel.findById(actor.guild);

        if (!guild) throw new UnauthorizedException("NOT_ENOUGH_RIGHTS");

        const isPending = guild.pendingRequests.some(id => id.toString() === targetId);
        if (!isPending) throw new BadRequestException("PLAYER_NOT_PENDING");

        const updateQuery: any = { $pull: { pendingRequests: new Types.ObjectId(targetId) } };
        if (act === 'accepted') {
            updateQuery.$addToSet = { members: new Types.ObjectId(targetId) };
        }

        await this.guildModel.findByIdAndUpdate(guild._id, updateQuery);

        if (act === 'accepted') {
            await this.userModel.findByIdAndUpdate(targetId, {
                guild: guild._id,
                role: 'regular',
                guildRank: 'member'
            });
        }

        return { message: act === 'accepted' ? 'PLAYER_ACCEPTED' : 'PLAYER_REFUSED' };
    }

    async changeRole(targetId: string, role: 'admin' | 'member', actorId: string) {
        const guild = await this.getVerifiedGuild(targetId, actorId, true);

        if (role === 'admin') {
            await this.userModel.findByIdAndUpdate(targetId, { guildRank: 'admin' });
        } else {
            await this.userModel.findByIdAndUpdate(targetId, { guildRank: 'member' });
        }
        return { message: 'ROLE_UPDATED' };
    }

    async transferLead(newLeaderId: string, actorId: string) {
        if (newLeaderId === actorId) throw new BadRequestException('ALREADY_LEADER');
        const guild = await this.getVerifiedGuild(newLeaderId, actorId, true);

        await this.userModel.findByIdAndUpdate(actorId, { role: 'regular', guildRank: 'member' });
        await this.userModel.findByIdAndUpdate(newLeaderId, { role: 'headFamily', guildRank: 'leader' });

        await this.guildModel.findByIdAndUpdate(guild._id, {
            leader: new Types.ObjectId(newLeaderId)
        });

        return { message: 'LEADERSHIP_TRANSFERRED' };
    }

    async excludeMember(targetId: string, actorId: string) {
        const guild = await this.getVerifiedGuild(targetId, actorId, false);

        if (targetId === guild.leader.toString()) {
            throw new BadRequestException("CANNOT_EXCLUDE_LEADER");
        }

        const targetUser = await this.userModel.findById(targetId);
        const targetIsAdmin = targetUser?.guildRank === 'admin';
        const actorIsLeader = guild.leader.toString() === actorId;

        if (targetIsAdmin && !actorIsLeader) {
            throw new UnauthorizedException("ADMIN_CANNOT_EXCLUDE_ADMIN");
        }

        await this.guildModel.findByIdAndUpdate(guild._id, {
            $pull: { members: new Types.ObjectId(targetId) }
        });

        await this.userModel.findByIdAndUpdate(targetId, { guild: null, role: 'regular', guildRank: 'none' });

        return { message: 'PLAYER_EXCLUDED' };
    }
}