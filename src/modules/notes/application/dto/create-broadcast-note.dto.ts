import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateBroadcastNoteDto {
  /** Texto do recado enviado aos alunos selecionados (ou a toda a carteira ativa do personal). */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1, { message: 'Escreva a mensagem do recado' })
  @MaxLength(1000, { message: 'O recado deve ter no máximo 1000 caracteres' })
  text: string;

  /** IDs específicos de alunos vinculados. Quando omitido ou vazio, envia para toda a carteira ativa. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  toIds?: string[];
}
