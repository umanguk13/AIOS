import { Injectable, signal } from '@angular/core';

@Injectable({providedIn:'root'})
export class ProfileService {
  readonly name = signal(sessionStorage.getItem('aios.profile.displayName') ?? '');
  save(value:string) {
    const name = value.trim().slice(0,60);
    if (name) sessionStorage.setItem('aios.profile.displayName',name);
    else sessionStorage.removeItem('aios.profile.displayName');
    this.name.set(name);
  }
}
