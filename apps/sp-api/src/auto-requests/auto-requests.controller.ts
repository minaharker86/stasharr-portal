import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { AutoRequestsService } from './auto-requests.service';
import {
  AutoRequestDefaultsDto,
  AutoRequestDefaultsResponseDto,
  StudioAutoRequestDto,
  UpdateStudioAutoRequestDto,
} from './dto/auto-request.dto';

@Controller('api')
export class AutoRequestsController {
  constructor(private readonly autoRequestsService: AutoRequestsService) {}

  @Get('studios/:studioId/auto-request')
  getStudio(
    @Param('studioId') studioId: string,
  ): Promise<StudioAutoRequestDto> {
    return this.autoRequestsService.getStudio(studioId);
  }

  @Put('studios/:studioId/auto-request')
  updateStudio(
    @Param('studioId') studioId: string,
    @Body() dto: UpdateStudioAutoRequestDto,
  ): Promise<StudioAutoRequestDto> {
    return this.autoRequestsService.updateStudio(studioId, dto);
  }

  @Get('auto-requests/defaults')
  getDefaults(): Promise<AutoRequestDefaultsResponseDto> {
    return this.autoRequestsService.getDefaultsWithOptions();
  }

  @Put('auto-requests/defaults')
  updateDefaults(
    @Body() dto: AutoRequestDefaultsDto,
  ): Promise<AutoRequestDefaultsResponseDto> {
    return this.autoRequestsService.updateDefaults(dto);
  }
}
