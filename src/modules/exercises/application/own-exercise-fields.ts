import { CreateExerciseDto } from './dto/create-exercise.dto';

/** O que a pessoa escreveu, pronto para gravar: exercício próprio já nasce em português. */
export function describeOwnExercise(
  dto: CreateExerciseDto,
  muscleGroup: { id: string; name: string },
) {
  const name = dto.name.trim();
  const target = dto.target.trim();
  const equipment = dto.equipment?.trim() || null;
  return {
    name,
    namePt: name,
    target,
    targetPt: target,
    bodyPart: muscleGroup.name,
    equipment,
    equipmentPt: equipment,
    instructions: dto.instructions?.trim() || null,
    muscleGroupId: muscleGroup.id,
  };
}
