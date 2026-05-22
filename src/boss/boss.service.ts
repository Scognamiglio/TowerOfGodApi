import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Boss } from './schemas/boss.schema';
import { BossRecord } from './schemas/boss-record.schema';
import { TeamsService } from '../teams/teams.service';

type BossRecordPayload = {
  bossId?: string;
  occurence?: number;
  score?: number;
  teams?: Array<string | string[]>;
  tags?: string[];
};

type BossPayload = {
  nameBoss?: string;
  effet?: string[];
};

type BossRecordData = {
  boss?: Types.ObjectId;
  occurence?: number;
  score?: number;
  teams?: Types.ObjectId[];
  tags?: string[];
};

type BossData = {
  name?: string;
  effet?: string[];
};

type BossStatsQuery = {
  bossId: string;
  occurence?: string;
  teamId?: string;
  tag?: string;
};

@Injectable()
export class BossService {
  constructor(
    @InjectModel(Boss.name) private bossModel: Model<Boss>,
    @InjectModel(BossRecord.name) private bossRecordModel: Model<BossRecord>,
    private readonly teamsService: TeamsService,
  ) {}

  async createResult(userId: string, payload: BossRecordPayload) {
    const recordData = await this.buildBossRecordData(userId, payload, true);
    const record = new this.bossRecordModel({
      user: new Types.ObjectId(userId),
      ...recordData,
    });

    return record.save();
  }

  async updateResult(userId: string, recordId: string, payload: BossRecordPayload) {
    if (!Types.ObjectId.isValid(recordId)) {
      throw new BadRequestException('RECORD_ID_INVALID');
    }

    const record = await this.bossRecordModel.findOne({
      _id: new Types.ObjectId(recordId),
      user: new Types.ObjectId(userId),
    });

    if (!record) {
      throw new NotFoundException('RECORD_NOT_FOUND');
    }

    const recordData = await this.buildBossRecordData(userId, payload, false);
    record.set(recordData);

    return record.save();
  }

  async deleteResult(userId: string, recordId: string) {
    if (!Types.ObjectId.isValid(recordId)) {
      throw new BadRequestException('RECORD_ID_INVALID');
    }

    const deletedRecord = await this.bossRecordModel.findOneAndDelete({
      _id: new Types.ObjectId(recordId),
      user: new Types.ObjectId(userId),
    });

    if (!deletedRecord) {
      throw new NotFoundException('RECORD_NOT_FOUND');
    }

    return { message: 'RECORD_DELETED' };
  }

  async createBoss(payload: BossPayload) {
    if (!payload.nameBoss) {
      throw new BadRequestException('NAME_BOSS_REQUIRED');
    }

    const bossData = await this.buildBossData(payload, true);
    const boss = new this.bossModel(bossData);

    return boss.save();
  }

  async updateBoss(bossId: string, payload: BossPayload) {
    if (!Types.ObjectId.isValid(bossId)) {
      throw new BadRequestException('BOSS_ID_INVALID');
    }

    const boss = await this.bossModel.findById(bossId);

    if (!boss) {
      throw new NotFoundException('BOSS_NOT_FOUND');
    }

    const bossData = await this.buildBossData(payload, false, bossId);
    boss.set(bossData);

    return boss.save();
  }

  async deleteBoss(bossId: string) {
    if (!Types.ObjectId.isValid(bossId)) {
      throw new BadRequestException('BOSS_ID_INVALID');
    }

    const boss = await this.bossModel.findById(bossId);

    if (!boss) {
      throw new NotFoundException('BOSS_NOT_FOUND');
    }

    const recordCount = await this.bossRecordModel.countDocuments({
      boss: new Types.ObjectId(bossId),
    });

    if (recordCount > 0) {
      throw new BadRequestException('BOSS_HAS_RECORDS');
    }

    await this.bossModel.findByIdAndDelete(bossId);

    return { message: 'BOSS_DELETED' };
  }

  async findBosses() {
    return this.bossModel.find().sort({ name: 1 }).exec();
  }

  async getStats(query: BossStatsQuery) {
    const match = await this.buildStatsMatch(query);

    if (query.occurence !== undefined) {
      return this.getOccurenceStats(match);
    }

    return this.getBestRecordsByOccurence(match);
  }

  async getBossFilters(bossId: string) {
    if (!Types.ObjectId.isValid(bossId)) {
      throw new BadRequestException('BOSS_ID_INVALID');
    }

    const boss = await this.bossModel.findById(bossId);

    if (!boss) {
      throw new NotFoundException('BOSS_NOT_FOUND');
    }

    const [filters] = await this.bossRecordModel.aggregate([
      { $match: { boss: new Types.ObjectId(bossId) } },
      {
        $facet: {
          tags: [
            { $unwind: '$tags' },
            {
              $group: {
                _id: '$tags',
                count: { $sum: 1 },
              },
            },
            {
              $project: {
                _id: 0,
                tag: '$_id',
                count: 1,
              },
            },
            { $sort: { tag: 1 } },
          ],
          occurences: [
            {
              $group: {
                _id: '$occurence',
                count: { $sum: 1 },
              },
            },
            {
              $project: {
                _id: 0,
                occurence: '$_id',
                count: 1,
              },
            },
            { $sort: { occurence: 1 } },
          ],
          teams: [
            { $unwind: '$teams' },
            {
              $group: {
                _id: '$teams',
                count: { $sum: 1 },
              },
            },
            {
              $lookup: {
                from: 'teams',
                localField: '_id',
                foreignField: '_id',
                as: 'team',
              },
            },
            {
              $project: {
                _id: 0,
                team: { $arrayElemAt: ['$team', 0] },
                count: 1,
              },
            },
            { $sort: { count: -1 } },
          ],
        },
      },
    ]);

    return {
      tags: filters?.tags ?? [],
      occurences: filters?.occurences ?? [],
      teams: filters?.teams ?? [],
    };
  }

  async findMine(userId: string) {
    return this.bossRecordModel
      .find({ user: new Types.ObjectId(userId) })
      .populate('boss')
      .populate('teams')
      .sort({ createdAt: -1 })
      .exec();
  }

  private async buildBossRecordData(
    userId: string,
    payload: BossRecordPayload,
    requireAllFields: boolean,
  ) {
    const recordData: BossRecordData = {};

    if (requireAllFields && !payload.bossId) {
      throw new BadRequestException('BOSS_REQUIRED');
    }

    if (payload.bossId !== undefined) {
      if (!Types.ObjectId.isValid(payload.bossId)) {
        throw new BadRequestException('BOSS_ID_INVALID');
      }

      const boss = await this.bossModel.findById(payload.bossId);

      if (!boss) {
        throw new NotFoundException('BOSS_NOT_FOUND');
      }

      recordData.boss = boss._id as Types.ObjectId;
    }

    if (requireAllFields && payload.occurence === undefined) {
      throw new BadRequestException('OCCURENCE_REQUIRED');
    }

    if (payload.occurence !== undefined) {
      if (!Number.isInteger(payload.occurence)) {
        throw new BadRequestException('OCCURENCE_MUST_BE_INTEGER');
      }

      recordData.occurence = payload.occurence;
    }

    if (requireAllFields && payload.score === undefined) {
      throw new BadRequestException('SCORE_REQUIRED');
    }

    if (payload.score !== undefined) {
      if (typeof payload.score !== 'number') {
        throw new BadRequestException('SCORE_MUST_BE_NUMBER');
      }

      recordData.score = payload.score;
    }

    if (requireAllFields || payload.teams !== undefined) {
      const teams = await this.teamsService.resolveManyForUser(
        userId,
        payload.teams ?? [],
      );
      recordData.teams = teams.map((team) => team._id as Types.ObjectId);
    }

    if (requireAllFields || payload.tags !== undefined) {
      if (payload.tags !== undefined && !Array.isArray(payload.tags)) {
        throw new BadRequestException('TAGS_MUST_BE_ARRAY');
      }

      if (payload.tags?.some((tag) => typeof tag !== 'string')) {
        throw new BadRequestException('TAGS_MUST_BE_STRING_ARRAY');
      }

      recordData.tags = payload.tags ?? [];
    }

    return recordData;
  }

  private async buildBossData(
    payload: BossPayload,
    requireName: boolean,
    currentBossId?: string,
  ) {
    const bossData: BossData = {};

    if (requireName && !payload.nameBoss) {
      throw new BadRequestException('NAME_BOSS_REQUIRED');
    }

    if (payload.nameBoss !== undefined) {
      if (!payload.nameBoss) {
        throw new BadRequestException('NAME_BOSS_REQUIRED');
      }

      const duplicateFilter: Record<string, unknown> = {
        name: payload.nameBoss,
      };

      if (currentBossId) {
        duplicateFilter._id = { $ne: new Types.ObjectId(currentBossId) };
      }

      const existingBoss = await this.bossModel.findOne(duplicateFilter);

      if (existingBoss) {
        throw new BadRequestException('BOSS_ALREADY_EXISTS');
      }

      bossData.name = payload.nameBoss;
    }

    if (payload.effet !== undefined) {
      if (!Array.isArray(payload.effet)) {
        throw new BadRequestException('EFFET_MUST_BE_ARRAY');
      }

      if (payload.effet.some((effet) => typeof effet !== 'string')) {
        throw new BadRequestException('EFFET_MUST_BE_STRING_ARRAY');
      }

      bossData.effet = payload.effet;
    }

    if (requireName && payload.effet === undefined) {
      bossData.effet = [];
    }

    return bossData;
  }

  private async buildStatsMatch(query: BossStatsQuery) {
    if (!query.bossId) {
      throw new BadRequestException('BOSS_REQUIRED');
    }

    if (!Types.ObjectId.isValid(query.bossId)) {
      throw new BadRequestException('BOSS_ID_INVALID');
    }

    const boss = await this.bossModel.findById(query.bossId);

    if (!boss) {
      throw new NotFoundException('BOSS_NOT_FOUND');
    }

    const match: Record<string, unknown> = {
      boss: new Types.ObjectId(query.bossId),
    };

    if (query.occurence !== undefined) {
      const occurence = Number(query.occurence);

      if (!Number.isInteger(occurence)) {
        throw new BadRequestException('OCCURENCE_MUST_BE_INTEGER');
      }

      match.occurence = occurence;
    }

    if (query.teamId) {
      if (!Types.ObjectId.isValid(query.teamId)) {
        throw new BadRequestException('TEAM_ID_INVALID');
      }

      match.teams = new Types.ObjectId(query.teamId);
    }

    if (query.tag) {
      match.tags = query.tag;
    }

    return match;
  }

  private async getOccurenceStats(match: Record<string, unknown>) {
    const [summary] = await this.bossRecordModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          moyenne: { $avg: '$score' },
          minRecord: { $min: '$score' },
          maxRecord: { $max: '$score' },
        },
      },
      { $project: { _id: 0, moyenne: 1, minRecord: 1, maxRecord: 1 } },
    ]);

    const detail = await this.bossRecordModel.aggregate([
      { $match: match },
      { $unwind: { path: '$teams', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: {
            team: '$teams',
            tags: '$tags',
          },
          moyenne: { $avg: '$score' },
          minRecord: { $min: '$score' },
          maxRecord: { $max: '$score' },
        },
      },
      {
        $lookup: {
          from: 'teams',
          localField: '_id.team',
          foreignField: '_id',
          as: 'team',
        },
      },
      {
        $project: {
          _id: 0,
          team: { $arrayElemAt: ['$team', 0] },
          tags: '$_id.tags',
          moyenne: 1,
          minRecord: 1,
          maxRecord: 1,
        },
      },
      { $sort: { maxRecord: -1 } },
    ]);

    return {
      moyenne: summary?.moyenne ?? 0,
      minRecord: summary?.minRecord ?? 0,
      maxRecord: summary?.maxRecord ?? 0,
      detail,
    };
  }

  private async getBestRecordsByOccurence(match: Record<string, unknown>) {
    return this.bossRecordModel.aggregate([
      { $match: match },
      { $sort: { occurence: 1, score: -1, createdAt: 1 } },
      {
        $group: {
          _id: '$occurence',
          record: { $first: '$$ROOT' },
        },
      },
      { $replaceRoot: { newRoot: '$record' } },
      {
        $lookup: {
          from: 'teams',
          localField: 'teams',
          foreignField: '_id',
          as: 'teams',
        },
      },
      {
        $project: {
          _id: 0,
          occurence: 1,
          maxRecord: '$score',
          tags: 1,
          teams: 1,
        },
      },
      { $sort: { occurence: 1 } },
    ]);
  }
}
