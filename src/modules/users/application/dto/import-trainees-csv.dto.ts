import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ImportTraineesCsvDto {
  /** Conteúdo textual do arquivo CSV (`nome;cpf;apelido;senha`, máx. 100 KB / 100 linhas). */
  @IsString()
  @IsNotEmpty({ message: 'Envie o conteúdo CSV para importar' })
  @MaxLength(100_000, { message: 'Arquivo CSV muito grande (máximo 100 KB)' })
  csv: string;
}
