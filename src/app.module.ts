import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthModule } from './auth/auth.module'
import { GuildsModule } from './guilds/guilds.module'
import { BossModule } from './boss/boss.module'
import { TeamsModule } from './teams/teams.module'

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => ({
        uri: configService.get<string>('MONGO_URI'),
        family: 4
      }),
    }),
    AuthModule, GuildsModule, TeamsModule, BossModule
  ],
})
export class AppModule {}
