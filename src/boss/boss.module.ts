import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BossController } from './boss.controller';
import { BossService } from './boss.service';
import { Boss, BossSchema } from './schemas/boss.schema';
import { BossRecord, BossRecordSchema } from './schemas/boss-record.schema';
import { TeamsModule } from '../teams/teams.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    AuthModule,
    TeamsModule,
    MongooseModule.forFeature([
      { name: Boss.name, schema: BossSchema },
      { name: BossRecord.name, schema: BossRecordSchema },
    ]),
  ],
  controllers: [BossController],
  providers: [BossService],
  exports: [BossService],
})
export class BossModule {}
