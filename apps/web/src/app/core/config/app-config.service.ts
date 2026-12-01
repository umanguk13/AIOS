import { Injectable, inject } from '@angular/core';

import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AppConfigService {
  readonly appName = environment.appName;
  readonly apiBaseUrl = environment.apiBaseUrl;
  readonly production = environment.production;
  readonly developmentAuthEnabled = environment.developmentAuthEnabled;
}
