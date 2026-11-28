import type { Page } from '@playwright/test';

export const signupRoute = '/lab/forms/input-essentials';

export class SignupForm {
  constructor(readonly page: Page) {}
  get name() {
    return this.page.getByLabel('Participant name', { exact: true });
  }
  get email() {
    return this.page.getByLabel('Email', { exact: true });
  }
  get workshop() {
    return this.page.getByLabel('Workshop', { exact: true });
  }
  get consent() {
    return this.page.getByRole('checkbox', {
      name: 'I am using synthetic participant details',
    });
  }
  get review() {
    return this.page.getByRole('button', { name: 'Review signup' });
  }
  get dialog() {
    return this.page.getByRole('dialog', { name: 'Review your signup' });
  }
  get cancel() {
    return this.dialog.getByRole('button', { name: 'Keep editing' });
  }
  get confirm() {
    return this.dialog.getByRole('button', { name: 'Confirm signup', exact: true });
  }
  get result() {
    return this.page.getByRole('complementary', { name: 'Signup confirmed locally' });
  }
  get reset() {
    return this.page.getByRole('button', { name: 'Reset exercise' });
  }
  async fillExample() {
    await this.name.fill('  Avery Example  ');
    await this.email.fill('avery@example.test');
    await this.workshop.selectOption('API testing');
    await this.page.getByRole('radio', { name: 'Independent', exact: true }).check();
    await this.consent.check();
  }
  async submitExample() {
    await this.fillExample();
    await this.review.click();
    await this.confirm.click();
  }
}
