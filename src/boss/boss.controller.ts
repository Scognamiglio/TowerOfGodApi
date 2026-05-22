import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { BossService } from './boss.service';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../auth/schemas/user.schema';

@Controller('boss')
export class BossController {
  constructor(private readonly bossService: BossService) {}

  @Post('result')
  @UseGuards(AuthGuard('jwt'))
  async createResult(@Body() body: any, @Req() req: any) {
    return this.bossService.createResult(req.user.userId, body);
  }

  @Put('result/:id')
  @UseGuards(AuthGuard('jwt'))
  async updateResult(
    @Param('id') recordId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.bossService.updateResult(req.user.userId, recordId, body);
  }

  @Delete('result/:id')
  @UseGuards(AuthGuard('jwt'))
  async deleteResult(@Param('id') recordId: string, @Req() req: any) {
    return this.bossService.deleteResult(req.user.userId, recordId);
  }

  @Roles(UserRole.IRREGULAR)
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Post()
  async createBoss(@Body() body: any, @Req() req: any) {
    return this.bossService.createBoss(body);
  }

  @Roles(UserRole.IRREGULAR)
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Put(':id')
  async updateBoss(@Param('id') bossId: string, @Body() body: any) {
    return this.bossService.updateBoss(bossId, body);
  }

  @Roles(UserRole.IRREGULAR)
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Delete(':id')
  async deleteBoss(@Param('id') bossId: string) {
    return this.bossService.deleteBoss(bossId);
  }

  @Get()
  async findBosses() {
    return this.bossService.findBosses();
  }

  @Get('stats')
  async getStats(
    @Query('bossId') bossId: string,
    @Query('occurence') occurence?: string,
    @Query('teamId') teamId?: string,
    @Query('tag') tag?: string,
  ) {
    return this.bossService.getStats({ bossId, occurence, teamId, tag });
  }

  @Get(':id/filters')
  async getBossFilters(@Param('id') bossId: string) {
    return this.bossService.getBossFilters(bossId);
  }

  @Get('results')
  @UseGuards(AuthGuard('jwt'))
  async findMine(@Req() req: any) {
    return this.bossService.findMine(req.user.userId);
  }

}
