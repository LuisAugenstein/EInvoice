import { Component } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly versions = window.einvoice?.versions;
  protected readonly platform = window.einvoice?.platform;
}
