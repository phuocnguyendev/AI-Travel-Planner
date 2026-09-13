import { IsString } from 'class-validator';

export class AgentDto {
  @IsString()
  goal: string;
}
