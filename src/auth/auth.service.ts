import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserRole } from './schemas/user.schema';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(@InjectModel(User.name) private userModel: Model<User>, private jwtService: JwtService) {}

  // INSCRIPTION
  async register(pseudo: string, login: string, pass: string) {
    const userExists = await this.userModel.findOne({ login });
    if (userExists) throw new BadRequestException('login.alreadyExist');

    const hashedPassword = await bcrypt.hash(pass, 10);

    const newUser = new this.userModel({
      pseudo,
      login,
      password: hashedPassword,
      role: UserRole.REGULAR,
    });

    return newUser.save();
  }

  async validateUser(login: string, pass: string): Promise<any> {
    const user = await this.userModel.findOne({ login });
    if (user && (await bcrypt.compare(pass, user.password))) {
      const { password, ...result } = user.toObject();
      return result;
    }
    return null;
  }

  async login(login: string, pass: string) {
    const user = await this.validateUser(login, pass);
    if (!user) return null;

    const payload = { sub: user._id, login: user.login, role: user.role };
    
    return {
      user: user,
      access_token: this.jwtService.sign(payload),
    };
  }
}