import { IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';

/** Vem junto do arquivo, no mesmo formulário. */
export class CreatePhotoDto {
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'A observação deve ter no máximo 300 caracteres' })
  note?: string;

  @IsOptional()
  @IsISO8601()
  takenAt?: string;
}
