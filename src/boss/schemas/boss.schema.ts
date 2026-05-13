import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class Boss extends Document {
  @Prop({ required: true, unique: true })
  name!: string;

  @Prop({ type: [String], default: [] })
  effet!: string[];
}

export const BossSchema = SchemaFactory.createForClass(Boss);
