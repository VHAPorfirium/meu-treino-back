import { IsNotEmpty, IsString } from 'class-validator';

export class SwapWorkoutExerciseDto {
  @IsString()
  @IsNotEmpty({ message: 'Escolha o exercício que vai entrar no lugar' })
  exerciseId: string;
}
