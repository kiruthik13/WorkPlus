import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Query,
  BadRequestException,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { TasksService } from './tasks.service';
import {
  AddCommentDto,
  AddWorkLogDto,
  CreateTaskDto,
  ReassignTaskDto,
  TransitionTaskDto,
  UpdateTaskDto,
} from './dto/task.dto';

@ApiTags('Tasks')
@ApiBearerAuth()
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  @ApiOperation({ summary: 'List tasks visible to the authenticated employee' })
  list(
    @CurrentActor() actor: AuthenticatedActor,
    @Query('limit') limit?: string,
    @Query('after') after?: string,
    @Query('known') known?: string,
  ) {
    if (limit === undefined && after === undefined && known === undefined) {
      return this.tasksService.list(actor);
    }
    if (typeof limit !== 'string' || !/^[1-9]\d{0,2}$/.test(limit) || Number(limit) > 200 ||
        (after !== undefined && (typeof after !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(after))) ||
        (known !== undefined && (typeof known !== 'string' || !/^[\da-f]{64}$/.test(known)))) {
      throw new BadRequestException('Invalid task page. Use a limit between 1 and 200 and a valid cursor.');
    }
    return this.tasksService.list(actor, { limit: Number(limit), after, known });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get full task details with history, comments, and work logs' })
  getById(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tasksService.getById(actor, id);
  }

  @Post()
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({ summary: 'Create a new task with concurrency-safe task code' })
  create(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreateTaskDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.tasksService.create(actor, dto, idempotencyKey);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update task properties (title, description, priority, dueDate, estimatedMinutes, progressPercent)' })
  update(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.updateTask(actor, id, dto);
  }

  @Post(':id/transition')
  @ApiOperation({ summary: 'Execute a validated task lifecycle state transition' })
  transition(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionTaskDto,
  ) {
    return this.tasksService.transition(actor, id, dto);
  }

  @Roles('cto', 'manager', 'team_lead')
  @Post(':id/assign')
  @ApiOperation({ summary: 'Reassign task to an authorized active employee' })
  reassign(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReassignTaskDto,
  ) {
    return this.tasksService.reassign(actor, id, dto);
  }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Add a comment to a task' })
  addComment(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddCommentDto,
  ) {
    return this.tasksService.addComment(actor, id, dto);
  }

  @Post(':id/work-logs')
  @ApiOperation({ summary: 'Record work log minutes on a task' })
  addWorkLog(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddWorkLogDto,
  ) {
    return this.tasksService.addWorkLog(actor, id, dto);
  }
}
