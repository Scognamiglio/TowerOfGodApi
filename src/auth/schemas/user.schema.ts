import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum UserRole {
  REGULAR = 'regular',
  RANKER = 'ranker',
  FAMILY_HEAD = 'family_head',
  IRREGULAR = 'irregular',
}

@Schema({ timestamps: true })
export class User extends Document {
  @Prop({ unique: true, required: true })
  pseudo!: string;

  @Prop({ unique: true, required: true })
  login!: string;

  @Prop({ required: true })
  password!: string;

  @Prop({ type: Types.ObjectId, ref: 'Guild', default: null })
  guild!: Types.ObjectId | null;

  @Prop({ default: 'none' })
  guildRank!: string;

  @Prop({ type: String, enum: UserRole, default: UserRole.REGULAR })
  role!: UserRole;
}

export const UserSchema = SchemaFactory.createForClass(User);