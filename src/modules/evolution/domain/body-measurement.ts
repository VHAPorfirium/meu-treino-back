import { BodyMeasurementType } from '@prisma/client';

/** Faixa aceita, só para pegar erro de digitação (805 no lugar de 80,5). Peso em kg, resto em cm. */
export const MEASUREMENT_LIMITS: Record<BodyMeasurementType, { minimum: number; maximum: number }> =
  {
    WEIGHT: { minimum: 20, maximum: 400 },
    WAIST: { minimum: 30, maximum: 250 },
    HIP: { minimum: 30, maximum: 250 },
    CHEST: { minimum: 30, maximum: 250 },
    ARM: { minimum: 10, maximum: 100 },
    THIGH: { minimum: 15, maximum: 150 },
    CALF: { minimum: 10, maximum: 100 },
  };

const MEASUREMENT_NAMES: Record<BodyMeasurementType, string> = {
  WEIGHT: 'O peso',
  WAIST: 'A cintura',
  HIP: 'O quadril',
  CHEST: 'O peitoral',
  ARM: 'O braço',
  THIGH: 'A coxa',
  CALF: 'A panturrilha',
};

export interface MeasurementValue {
  type: BodyMeasurementType;
  value: number;
}

/** O que há de errado com o valor, ou `null`. */
export function describeMeasurementProblem({ type, value }: MeasurementValue): string | null {
  const { minimum, maximum } = MEASUREMENT_LIMITS[type];
  if (value >= minimum && value <= maximum) return null;
  const unit = type === BodyMeasurementType.WEIGHT ? 'kg' : 'cm';
  return `${MEASUREMENT_NAMES[type]} precisa ficar entre ${minimum} e ${maximum} ${unit}.`;
}
