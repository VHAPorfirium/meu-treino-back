import { TraineeGoal } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const HEIGHT_MESSAGE = 'A altura precisa ficar entre 100 e 250 cm.';
const TARGET_WEIGHT_MESSAGE = 'O peso que você quer alcançar precisa ficar entre 20 e 400 kg.';

/** Só o que vier muda; `null` apaga a informação. */
export class UpdateTraineeProfileDto {
  @IsOptional()
  @IsEnum(TraineeGoal, { message: 'Escolha um dos objetivos da lista.' })
  goal?: TraineeGoal | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(200, { message: 'Escreva o objetivo em até 200 letras.' })
  goalDetails?: string | null;

  @IsOptional()
  @IsInt({ message: HEIGHT_MESSAGE })
  @Min(100, { message: HEIGHT_MESSAGE })
  @Max(250, { message: HEIGHT_MESSAGE })
  heightInCentimeters?: number | null;

  @IsOptional()
  @IsNumber({}, { message: TARGET_WEIGHT_MESSAGE })
  @Min(20, { message: TARGET_WEIGHT_MESSAGE })
  @Max(400, { message: TARGET_WEIGHT_MESSAGE })
  targetWeight?: number | null;

  /** Vira a medida de peso de hoje: é de lá que o peso atual é lido. */
  @IsOptional()
  @IsNumber({}, { message: 'Informe o peso em números.' })
  currentWeight?: number;
}
