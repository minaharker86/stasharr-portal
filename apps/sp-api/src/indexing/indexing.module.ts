import { Module } from '@nestjs/common';
import { IntegrationsModule } from '../integrations/integrations.module';
import { StashModule } from '../providers/stash/stash.module';
import { StashdbModule } from '../providers/stashdb/stashdb.module';
import { WhisparrModule } from '../providers/whisparr/whisparr.module';
import { IndexingController } from './indexing.controller';
import { IndexingScheduler } from './indexing.scheduler';
import { IndexingService } from './indexing.service';
import { StudioIndexService } from './studio-index.service';
import { SyncStateService } from './sync-state.service';

@Module({
  imports: [IntegrationsModule, WhisparrModule, StashModule, StashdbModule],
  controllers: [IndexingController],
  providers: [
    SyncStateService,
    IndexingService,
    StudioIndexService,
    IndexingScheduler,
  ],
  exports: [SyncStateService, IndexingService, StudioIndexService],
})
export class IndexingModule {}
