/** Pasta da foto e do vídeo dos exercícios próprios; dentro dela, uma por personal. */
export const EXERCISE_MEDIA_FOLDER = 'exercicios';

/** Rota que entrega o arquivo. É o que fica gravado no exercício. */
const MEDIA_ROUTE = '/api/exercises/media/';

export const trainerMediaFolder = (trainerId: string) => `${EXERCISE_MEDIA_FOLDER}/${trainerId}`;

export const mediaUrlOf = (path: string) => path.replace(`${EXERCISE_MEDIA_FOLDER}/`, MEDIA_ROUTE);

/** `null` para a mídia do catálogo, que não mora aqui. */
export const mediaPathOf = (url: string | null): string | null =>
  url?.startsWith(MEDIA_ROUTE) ? url.replace(MEDIA_ROUTE, `${EXERCISE_MEDIA_FOLDER}/`) : null;
