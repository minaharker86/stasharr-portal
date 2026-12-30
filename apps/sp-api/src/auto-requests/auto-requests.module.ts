import { Module } from '@nestjs/common';
import { IndexingModule } from '../indexing/indexing.module';
import { IntegrationsModule } from '../integrations/integrations.module';
import { StashdbModule } from '../providers/stashdb/stashdb.module';
import { WhisparrModule } from '../providers/whisparr/whisparr.module';
import { RequestsModule } from '../requests/requests.module';
import { AutoRequestJobService } from './auto-request-job.service';
import { AutoRequestsController } from './auto-requests.controller';
import { AutoRequestsService } from './auto-requests.service';

@Module({
  imports: [
    IndexingModule,
    IntegrationsModule,
    WhisparrModule,
    StashdbModule,
    RequestsModule,
  ],
  controllers: [AutoRequestsController],
  providers: [AutoRequestsService, AutoRequestJobService],
})
export class AutoRequestsModule {}
