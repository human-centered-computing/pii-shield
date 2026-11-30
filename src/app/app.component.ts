import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ShieldEditorComponent } from './components/shield-editor/shield-editor.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, ShieldEditorComponent],
  template: `<app-shield-editor></app-shield-editor>`
})
export class AppComponent {}
