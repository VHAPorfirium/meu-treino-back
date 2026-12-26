import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class HistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

/** Histórico visto pelo personal: de todos os alunos ou, com `userId`, de um só. */
export class TraineesHistoryQueryDto extends HistoryQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  userId?: string;
}
