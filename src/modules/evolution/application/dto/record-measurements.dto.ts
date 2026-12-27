import { BodyMeasurementType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNumber,
  Matches,
  ValidateNested,
} from 'class-validator';

class MeasurementValueDto {
  @IsEnum(BodyMeasurementType, { message: 'Escolha uma das medidas da lista.' })
  type: BodyMeasurementType;

  @IsNumber({}, { message: 'Informe a medida em números.' })
  value: number;
}

export class RecordMeasurementsDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, {
    message: 'Informe o dia no formato AAAA-MM-DD',
  })
  dayKey: string;

  @IsArray()
  @ArrayNotEmpty({ message: 'Informe pelo menos uma medida.' })
  @ArrayUnique(({ type }: MeasurementValueDto) => type, {
    message: 'Cada medida pode aparecer uma vez só.',
  })
  @ValidateNested({ each: true })
  @Type(() => MeasurementValueDto)
  values: MeasurementValueDto[];
}
