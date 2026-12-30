import { providePrimeNG } from 'primeng/config';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { AppComponent } from './app.component';

const ledger = definePreset(Aura, { semantic: {
  primary: { 50:'{teal.50}',100:'{teal.100}',200:'{teal.200}',300:'{teal.300}',400:'{teal.400}',
             500:'#147363',600:'#106556',700:'#0b584a',800:'{teal.800}',900:'{teal.900}',950:'{teal.950}' }
}});
bootstrapApplication(AppComponent, {providers:[
  provideHttpClient(), providePrimeNG({theme:{preset:ledger,options:{darkModeSelector:false}}})
]})
  .catch((error: unknown) => console.error('Application startup failed', error));
