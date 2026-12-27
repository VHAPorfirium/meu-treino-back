import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../shared/auth/current-user.decorator';
import { AuthUser } from '../../shared/auth/jwt-payload';
import { Roles } from '../../shared/auth/roles.decorator';
import { RecordMeasurementsDto } from './application/dto/record-measurements.dto';
import { UpdateTraineeProfileDto } from './application/dto/update-trainee-profile.dto';
import { DeleteMeasurementUseCase } from './application/use-cases/delete-measurement.use-case';
import { GetEvolutionUseCase } from './application/use-cases/get-evolution.use-case';
import { RecordMeasurementsUseCase } from './application/use-cases/record-measurements.use-case';
import { UpdateTraineeProfileUseCase } from './application/use-cases/update-trainee-profile.use-case';

@Controller('evolution')
export class EvolutionController {
  constructor(
    private readonly getEvolution: GetEvolutionUseCase,
    private readonly updateProfile: UpdateTraineeProfileUseCase,
    private readonly recordMeasurements: RecordMeasurementsUseCase,
    private readonly deleteMeasurement: DeleteMeasurementUseCase,
  ) {}

  // GET /api/evolution  (TRAINEE) — a própria evolução
  @Roles(Role.TRAINEE)
  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.getEvolution.getOwn(user.userId);
  }

  // GET /api/evolution/trainee/:traineeId  (PERSONAL) — só aluno com vínculo ativo
  @Roles(Role.PERSONAL)
  @Get('trainee/:traineeId')
  ofTrainee(@CurrentUser() trainer: AuthUser, @Param('traineeId') traineeId: string) {
    return this.getEvolution.getOfTrainee(trainer.userId, traineeId);
  }

  // PATCH /api/evolution/profile  (TRAINEE) — objetivo, altura e pesos
  @Roles(Role.TRAINEE)
  @Patch('profile')
  @HttpCode(204)
  changeProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateTraineeProfileDto) {
    return this.updateProfile.execute(user.userId, dto);
  }

  // POST /api/evolution/measurements { dayKey, values: [{ type, value }] }  (TRAINEE)
  @Roles(Role.TRAINEE)
  @Post('measurements')
  @HttpCode(204)
  recordOwn(@CurrentUser() user: AuthUser, @Body() dto: RecordMeasurementsDto) {
    return this.recordMeasurements.recordOwn(user.userId, dto);
  }

  // POST /api/evolution/trainee/:traineeId/measurements  (PERSONAL)
  @Roles(Role.PERSONAL)
  @Post('trainee/:traineeId/measurements')
  @HttpCode(204)
  recordForTrainee(
    @CurrentUser() trainer: AuthUser,
    @Param('traineeId') traineeId: string,
    @Body() dto: RecordMeasurementsDto,
  ) {
    return this.recordMeasurements.recordForTrainee(trainer.userId, traineeId, dto);
  }

  // DELETE /api/evolution/measurements/:id  (TRAINEE, PERSONAL que registrou)
  @Roles(Role.TRAINEE, Role.PERSONAL)
  @Delete('measurements/:id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id') measurementId: string) {
    return this.deleteMeasurement.execute(user.userId, measurementId);
  }
}
