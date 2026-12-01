import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, filter, map } from 'rxjs';

import { AppConfigService } from '../config/app-config.service';
import { ApiResponse } from '../models/api.models';
import { AssistantOptions, OrchestrationRequest, OrchestrationResponse } from '../models/orchestrator.models';

@Injectable({ providedIn: 'root' })
export class OrchestratorApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly endpoint = `${this.config.apiBaseUrl}/v1/ai/orchestrate`;

  options() {
    return this.http.get<ApiResponse<AssistantOptions>>(`${this.config.apiBaseUrl}/v1/ai/assistant-options`);
  }

  orchestrate(request: OrchestrationRequest, idempotencyKey?: string, onStage?: (stage:string)=>void): Observable<ApiResponse<OrchestrationResponse>> {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
    if (onStage) return defer(() => {
      const stream = new AssistantStream(onStage);
      return this.http.post(this.endpoint, request, {headers:{...headers,Accept:'application/x-ndjson'},observe:'events',reportProgress:true,responseType:'text'}).pipe(
        map(event => {
          if (event.type === HttpEventType.DownloadProgress && 'partialText' in event && typeof event.partialText === 'string') stream.read(event.partialText);
          if (event.type === HttpEventType.Response) return stream.finish(event.body ?? '');
          return null;
        }), filter((value): value is ApiResponse<OrchestrationResponse> => value !== null)
      );
    });
    return this.http.post<ApiResponse<OrchestrationResponse>>(this.endpoint, request, { headers });
  }
}

/** XHR progress supplies cumulative text; consume each complete NDJSON frame exactly once. */
export class AssistantStream {
  private offset = 0;
  private result?: ApiResponse<OrchestrationResponse>;
  constructor(private readonly stage:(value:string)=>void) {}
  read(text:string) {
    if (text.length > 2_000_000) throw new Error('Assistant response exceeds the stream limit.');
    let end:number;
    while ((end=text.indexOf('\n',this.offset)) !== -1) {
      const line=text.slice(this.offset,end); this.offset=end+1;
      if (!line.trim()) continue;
      if (this.result) throw new Error('Unexpected frame after the completed reply.');
      const frame:unknown = JSON.parse(line);
      if (!frame || typeof frame!=='object' || !('type' in frame)) throw new Error('Invalid Assistant stream frame.');
      if (frame.type==='stage' && 'stage' in frame && typeof frame.stage==='string') this.stage(frame.stage);
      else if (frame.type==='error' && 'error' in frame && frame.error && typeof frame.error==='object' && 'message' in frame.error && typeof frame.error.message==='string') throw new Error(frame.error.message);
      else if (frame.type==='result' && 'data' in frame && isReply(frame.data)) this.result={success:true,data:frame.data};
      else throw new Error('Unrecognized Assistant stream response.');
    }
  }
  finish(text:string) {
    this.read(text);
    if (!this.result || text.slice(this.offset).trim()) throw new Error('Connection ended before a complete reply was received. Retry to recover the submission.');
    return this.result;
  }
}

function record(value:unknown):value is Record<string,unknown> {
  return !!value && typeof value==='object' && !Array.isArray(value);
}
function isReply(value:unknown):value is OrchestrationResponse {
  if (!record(value) || !record(value['conversation']) || !record(value['execution'])) return false;
  const thread = value['conversation'], execution=value['execution'];
  const validMessage = (m:unknown,role:string) => record(m) && typeof m['id']==='string' && m['role']===role
    && m['conversationId']===thread['id'] && typeof m['content']==='string' && record(m['metadata']);
  return typeof thread['id']==='string' && execution['state']==='COMPLETED' && execution['conversationId']===thread['id']
    && (thread['status']==='active' || thread['status']==='archived') && validMessage(value['userMessage'],'user') && validMessage(value['assistantMessage'],'assistant');
}
