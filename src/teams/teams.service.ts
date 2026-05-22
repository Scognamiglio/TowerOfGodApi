import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Team } from './schemas/team.schema';

@Injectable()
export class TeamsService {
  constructor(@InjectModel(Team.name) private teamModel: Model<Team>) {}

  async resolveManyForUser(userId: string, teams: Array<string | string[]> = []) {
    if (teams.length === 0) {
      return [];
    }

    const existingTeamIds = teams.filter(
      (team): team is string => typeof team === 'string',
    );
    const newTeams = teams.filter((team): team is string[] =>
      Array.isArray(team),
    );

    if (existingTeamIds.length + newTeams.length !== teams.length) {
      throw new BadRequestException('TEAMS_INVALID_FORMAT');
    }

    const existingTeams = await this.findExistingTeamsForUser(
      userId,
      existingTeamIds,
    );
    const createdTeams = await this.createManyForUser(userId, newTeams);

    return [...existingTeams, ...createdTeams];
  }

  async createManyForUser(userId: string, teams: string[][] = []) {
    if (teams.length === 0) {
      return [];
    }

    const isValidTeams = teams.every(
      (team) =>
        Array.isArray(team) &&
        team.every((character) => typeof character === 'string'),
    );

    if (!isValidTeams) {
      throw new BadRequestException('TEAMS_MUST_BE_ARRAY_OF_STRING_ARRAYS');
    }

    const userObjectId = new Types.ObjectId(userId);

    return this.teamModel.insertMany(
      teams.map((characters) => ({
        user: userObjectId,
        characters,
      })),
    );
  }

  private async findExistingTeamsForUser(userId: string, teamIds: string[]) {
    if (teamIds.length === 0) {
      return [];
    }

    const invalidTeamId = teamIds.find((teamId) => !Types.ObjectId.isValid(teamId));

    if (invalidTeamId) {
      throw new BadRequestException('TEAM_ID_INVALID');
    }

    const teams = await this.teamModel
      .find({
        _id: { $in: teamIds.map((teamId) => new Types.ObjectId(teamId)) },
        user: new Types.ObjectId(userId),
      })
      .exec();

    if (teams.length !== teamIds.length) {
      throw new NotFoundException('TEAM_NOT_FOUND');
    }

    return teams;
  }

  async findMine(userId: string) {
    return this.findForUser(userId);
  }

  async findForUser(userId: string) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('USER_ID_INVALID');
    }

    return this.teamModel
      .find({ user: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .exec();
  }
}
