import { Global, Module } from '@nestjs/common';
import { MediaController, UploadsController } from './media.controller';
import { MediaService } from './media.service';

@Global()
@Module({
  controllers: [MediaController, UploadsController],
  providers: [MediaService],
  exports: [MediaService],
})
export class MediaModule {}
