import { Controller, Post, Body, Get, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  async register(@Body() body: any) {
    return this.authService.register(body.pseudo, body.login, body.password);
  }

  @Post('login')
  async login(@Body() body: any) {
    const result = await this.authService.login(body.login, body.password);

    if (!result) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    return {
      message: 'Connexion réussie',
      ...result,
    };
  }

  @Get('users')
  async getUsers() {
    return this.authService.getAllUsers();
  }
}