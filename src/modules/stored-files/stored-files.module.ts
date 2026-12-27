import { Module } from '@nestjs/common';
import { DeleteOrphanFilesUseCase } from './application/delete-orphan-files.use-case';
import { ReadStorageUsageUseCase } from './application/read-storage-usage.use-case';
import { StoredFilesScheduler } from './infrastructure/stored-files.scheduler';

@Module({
  providers: [DeleteOrphanFilesUseCase, ReadStorageUsageUseCase, StoredFilesScheduler],
  exports: [ReadStorageUsageUseCase],
})
export class StoredFilesModule {}
