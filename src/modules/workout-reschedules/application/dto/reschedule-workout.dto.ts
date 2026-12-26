import { IsNotEmpty, IsString, Matches } from 'class-validator';

const DAY_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const DAY_KEY_MESSAGE = 'Informe o dia no formato AAAA-MM-DD';

export class RescheduleWorkoutDto {
  @IsString()
  @IsNotEmpty()
  workoutId: string;

  /** Dia em que o treino cairia pela rotina. */
  @Matches(DAY_KEY_PATTERN, { message: DAY_KEY_MESSAGE })
  originalDayKey: string;

  /** Dia em que o aluno vai treinar. */
  @Matches(DAY_KEY_PATTERN, { message: DAY_KEY_MESSAGE })
  scheduledDayKey: string;
}
