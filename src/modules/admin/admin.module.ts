import { Module } from '@nestjs/common';
import { StoredFilesModule } from '../stored-files/stored-files.module';
import { AdminController } from './admin.controller';
import { GetAdminOverviewUseCase } from './application/get-admin-overview.use-case';

@Module({
  imports: [StoredFilesModule],
  controllers: [AdminController],
  providers: [GetAdminOverviewUseCase],
})
export class AdminModule {}
