import { 
  Controller, 
  Post, 
  Get,
  Patch,
  Delete,
  Param,
  Query,
  Body, 
  UseGuards, 
  Req, 
  BadRequestException 
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { GuildsService } from './guilds.service';

@Controller('guilds')
export class GuildsController {
  constructor(private readonly guildsService: GuildsService) {}

  @Post('create')
  @UseGuards(AuthGuard('jwt'))
  async create(
    @Body('name') name: string,
    @Body('leaderId') leaderId: string,
    @Req() req: any,
  ) {
    if (!name) {
      throw new BadRequestException('Le nom de la guilde est obligatoire.');
    }

    const userIdFromToken = req.user.userId;
    return this.guildsService.createGuild(name, userIdFromToken, leaderId);
  }

  @Get()
  async findAll(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10
  ) {
    return this.guildsService.findAll(Number(page), Number(limit));
  }

  @Get('search')
  async search(
    @Query('name') name: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10
  ) {
    return this.guildsService.searchByName(name, Number(page), Number(limit));
  }

  @Get('requests')
  @UseGuards(AuthGuard('jwt'))
  async getRequests(@Req() req: any) {
    return this.guildsService.getPendingRequests(req.user.userId);
  }

  @Post('join/:id')
  @UseGuards(AuthGuard('jwt'))
  join(@Param('id') guildId: string, @Req() req) {
    console.log('Controller atteint !');
    return this.guildsService.requestToJoin(guildId, req.user.userId);
  }

  @Post('accept')
  @UseGuards(AuthGuard('jwt'))
  accept(@Body('targetId') tId: string, @Req() req) {
    return this.guildsService.acceptMember(tId, req.user.userId);
  }

  @Patch('role')
  @UseGuards(AuthGuard('jwt'))
  changeRole(@Body() body: any, @Req() req) {
    return this.guildsService.changeRole(body.targetId, body.role, req.user.userId);
  }

  @Patch('transfer-lead')
  @UseGuards(AuthGuard('jwt'))
  transfer(@Body('newLeaderId') nId: string, @Req() req) {
    return this.guildsService.transferLead(nId, req.user.userId);
  }

  @Delete('leave')
  @UseGuards(AuthGuard('jwt'))
  leave(@Req() req) {
    return this.guildsService.leaveGuild(req.user.userId);
  }

  @Get('members')
  @UseGuards(AuthGuard('jwt'))
  async getMembers(@Req() req: any) {
    return this.guildsService.getMembers(req.user.userId);
  }

  @Delete('kick/:targetId')
  @UseGuards(AuthGuard('jwt'))
  async kickMember(@Param('targetId') targetId: string, @Req() req: any) {
    return this.guildsService.excludeMember(targetId, req.user.userId);
  }
}