import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class BossRecord extends Document {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  user!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Boss', required: true })
  boss!: Types.ObjectId;

  @Prop({ required: true })
  occurence!: number;

  @Prop({ required: true })
  score!: number;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'Team' }], default: [] })
  teams!: Types.ObjectId[];

  @Prop({ type: [String], default: [] })
  tags!: string[];
}

export const BossRecordSchema = SchemaFactory.createForClass(BossRecord);
