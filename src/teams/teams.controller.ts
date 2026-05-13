import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { TeamsService } from './teams.service';

@Controller('teams')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  @UseGuards(AuthGuard('jwt'))
  async findMine(@Req() req: any) {
    return this.teamsService.findMine(req.user.userId);
  }
}
