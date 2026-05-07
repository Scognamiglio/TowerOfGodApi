import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Guild extends Document {
  @Prop({ required: true, unique: true })
  name!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  leader!: Types.ObjectId;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'User' }] })
  admins!: Types.ObjectId[];

  @Prop({ type: [{ type: Types.ObjectId, ref: 'User' }] })
  members!: Types.ObjectId[];

  @Prop({ type: [{ type: Types.ObjectId, ref: 'User' }] })
  pendingRequests!: Types.ObjectId[];
}

export const GuildSchema = SchemaFactory.createForClass(Guild);