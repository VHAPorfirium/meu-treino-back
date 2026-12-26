import { performedExerciseId } from './performed-exercise';

const workoutExercise = { exerciseId: 'atual' };

describe('exercício realmente feito numa sessão', () => {
  it('vale o do treino quando nada mudou', () => {
    expect(
      performedExerciseId({ actualExerciseId: null, prescribedExerciseId: null, workoutExercise }),
    ).toBe('atual');
  });

  it('se o personal trocou depois, vale o que estava no treino naquele dia', () => {
    expect(
      performedExerciseId({
        actualExerciseId: null,
        prescribedExerciseId: 'antigo',
        workoutExercise,
      }),
    ).toBe('antigo');
  });

  it('se o aluno trocou na hora, vale o que ele fez', () => {
    expect(
      performedExerciseId({
        actualExerciseId: 'feito',
        prescribedExerciseId: 'antigo',
        workoutExercise,
      }),
    ).toBe('feito');
  });
});
