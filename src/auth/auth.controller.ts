import { Controller, Post, Body, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  async register(@Body() body: any) {
    // Note: Utiliser un DTO serait plus propre, mais on garde ta structure
    return this.authService.register(body.pseudo, body.login, body.password);
  }

  @Post('login')
  async login(@Body() body: any) {
    // 1. On demande au service de vérifier les identifiants ET de générer le token
    const result = await this.authService.login(body.login, body.password);
    
    if (!result) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    // 2. On retourne l'objet complet (message + user + access_token)
    return {
      message: 'Connexion réussie',
      ...result, // Contient "user" et "access_token"
    };
  }
}