import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MAX_PAGE_SIZE } from '../../infrastructure/prisma-exercise.repository';

export class ListExercisesQuery {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  muscleGroup?: string; // nome do grupo (body_part slug) ou id

  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  equipment?: string;

  /** Quando true (PERSONAL), filtra apenas exercícios próprios criados pelo personal. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  onlyOwn?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  /** Máximo por página = MAX_PAGE_SIZE (200). Acima disso o request é rejeitado. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;
}
