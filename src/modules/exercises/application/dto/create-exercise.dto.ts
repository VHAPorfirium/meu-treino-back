import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateExerciseDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2, { message: 'O nome do exercício deve ter pelo menos 2 caracteres' })
  @MaxLength(120, { message: 'O nome do exercício deve ter no máximo 120 caracteres' })
  name: string;

  @IsString()
  @IsNotEmpty({ message: 'Selecione o grupo muscular' })
  muscleGroupId: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2, { message: 'Informe o músculo alvo (mínimo 2 caracteres)' })
  @MaxLength(80, { message: 'O músculo alvo deve ter no máximo 80 caracteres' })
  target: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(80, { message: 'O equipamento deve ter no máximo 80 caracteres' })
  equipment?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000, { message: 'As instruções devem ter no máximo 2000 caracteres' })
  instructions?: string;

  /** Foto já enviada em `POST /exercises/media`; num vídeo, é a capa. `null` tira a que existe. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  photoPath?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  videoPath?: string | null;
}
