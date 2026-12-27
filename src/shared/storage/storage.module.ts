import { Global, Module } from '@nestjs/common';
import { DiskFileStorage } from './disk-file-storage';
import { FILE_STORAGE } from './file-storage';
import { SupabaseStorageService } from './supabase-storage.service';
import { UploadReceiverService } from './upload-receiver.service';

@Global()
@Module({
  providers: [
    { provide: FILE_STORAGE, useClass: DiskFileStorage },
    UploadReceiverService,
    SupabaseStorageService,
  ],
  exports: [FILE_STORAGE, UploadReceiverService, SupabaseStorageService],
})
export class StorageModule {}
