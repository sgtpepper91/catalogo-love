import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 930 } });
page.setDefaultTimeout(5500);
page.on('pageerror', (e) => console.log('page error', e.message));
page.on('console', (message) => {
  if (message.type() === 'error') console.log(message.text().slice(0, 200));
});
const url = 'http://127.0.0.1:5055';
const click = async (name) => page.getByRole('button', { name, exact: true }).first().click();
async function checkLayout() {
  const brand = page.getByRole('link', { name: 'Tienda LoVe', exact: true });
  assert.equal(await brand.getAttribute('href'), '/');
  await page.waitForFunction(() => document.querySelector('.brand img')?.naturalWidth);
  for (const width of [320, 390, 820, 1366]) {
    await page.setViewportSize({ width, height: 915 });
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth));
    if (process.env.SCREENSHOTS)
      await page.screenshot({
        path:
          '/private/tmp/tienda-' + (page.url().includes('admin') ? 'admin' : 'catalog') + width + '.png',
      });
  }
}
try {
  await page.goto(url);
  assert.equal(await page.title(), 'Tienda LoVe');
  await page.getByText('Aqua Deep Blue').first().waitFor();
  await page.waitForFunction(() => document.querySelector('.photo img')?.naturalWidth);
  // Vite puede incluir un hash en la URL de la imagen compilada.
  const favicon = await page.locator('link[rel~="icon"]').evaluate((link) => link.href);
  assert.equal(new URL(favicon).origin, url);
  for (const [file, href] of [
    ['favicon.svg', favicon],
    ['tienda-love-logo.svg', url + '/tienda-love-logo.svg'],
    ['tienda-love-logo-claro.svg', url + '/tienda-love-logo-claro.svg'],
  ]) {
    const response = await page.request.get(href, { maxRedirects: 0 });
    assert.equal(response.status(), 200, href);
    assert.match(response.headers()['content-type'], /^image\/svg\+xml/, href);
    assert.deepEqual(await response.body(), readFileSync('public/' + file), file);
  }
  await checkLayout();
  assert.equal(await page.getByText('Admin', { exact: true }).count(), 0);
  assert.equal(await page.getByRole('checkbox', { name: 'Solo disponibles' }).count(), 0);
  await click('Ropa');
  await page.getByText('Limpiar filtros').click();
  await page.getByText('Ver detalles').click();
  await page.getByText('Volver al catálogo').waitFor();
  await page.goto(url + '/admin');
  const p = page.waitForEvent('popup');
  await click('Continuar con Google');
  const popup = await p;
  await popup.waitForLoadState('domcontentloaded');
  await popup.waitForTimeout(500);

  const email = 'admin@example.test';
  if (await popup.getByText(email, { exact: true }).count())
    await popup.getByText(email, { exact: true }).first().click();
  else {
    await popup.getByText('Add new account', { exact: false }).first().click();
    await popup.locator('input').first().fill(email);
    await popup.getByText('Sign in with Google.com', { exact: true }).click();
  }

  await page.getByText('Movimientos recientes').waitFor();
  await checkLayout();
  const dialog = page.locator('dialog');
  const field = (name) => dialog.locator('[name="' + name + '"]');
  const saved = async (label = 'Guardar') => {
    await click(label);
    try {
      await dialog.waitFor({ state: 'detached' });
    } catch (e) {
      console.log(await dialog.innerText());
      throw e;
    }
  };
  const storefront = await browser.newPage();
  const unavailable = 'Este producto no está disponible por el momento.';
  await storefront.goto(url + '/products/p');
  await storefront.getByRole('heading', { name: 'Aqua Deep Blue' }).waitFor();
  await click('Nueva venta');
  await field('customerId').selectOption('c');
  await field('method').selectOption('credit');
  await dialog.locator('.sale-line select').selectOption('p:main');
  await saved('Confirmar venta');
  await storefront.getByText(unavailable).waitFor();
  await storefront.getByRole('link', { name: 'Volver al catálogo' }).click();
  await storefront.getByText('Por el momento no hay productos disponibles.').waitFor();
  await page.getByText('Venta a crédito', { exact: false }).waitFor();
  await click('Pagos');
  await click('Registrar abono');
  await field('customerId').selectOption('c');
  await field('amount').fill('700');
  await saved();
  await click('Ventas');
  await page.getByText('Ver venta').click();
  await click('Devolver');
  await dialog.locator('input[type=number]').fill('1');
  await dialog.getByText(/Reembolso.*700/).waitFor();
  await saved();
  await click('Devoluciones');
  await page.getByText('$700.00').first().waitFor();
  await storefront.getByRole('heading', { name: 'Aqua Deep Blue' }).waitFor();
  await click('Inventario');
  await click('Ajustar');
  assert.equal(await field('reason').count(), 0);
  await field('quantity').fill('0');
  await saved();
  await page.getByText('Ajuste por conteo', { exact: true }).first().waitFor();
  await storefront.getByText('Por el momento no hay productos disponibles.').waitFor();
  await click('Ajustar');
  await field('mode').selectOption('entry');
  await field('quantity').fill('3');
  await saved();
  await page.getByText('Entrada de mercancía', { exact: true }).first().waitFor();
  await storefront.getByRole('heading', { name: 'Aqua Deep Blue' }).waitFor();
  await click('Categorías');
  await click('Nueva categoría');
  await field('name').fill('Otros');
  await saved();
  await click('Clientes');
  await click('Nuevo cliente');
  await field('name').fill('Cliente local');
  await field('openingBalance').fill('430.75');
  await saved();
  const customer = page.getByRole('row').filter({ hasText: 'Cliente local' });
  await customer.getByText('$430.75', { exact: true }).waitFor();
  await click('Cliente local');
  await page.getByText('Historial de Cliente local').waitFor();
  await page.getByText(/^Saldo inicial #/).waitFor();
  await click('Pagos');
  await click('Registrar abono');
  await field('customerId').selectOption({ label: 'Cliente local · Saldo $430.75' });
  await field('amount').fill('100');
  await saved();
  await click('Clientes');
  await customer.getByText('$330.75', { exact: true }).waitFor();
  await customer.getByRole('button', { name: 'Editar' }).click();
  assert.equal(await field('openingBalance').count(), 0);
  await click('Cancelar');
  await click('Productos');
  await click('Editar');
  await dialog.locator('img').waitFor();
  await saved();
  await click('Nuevo producto');
  await field('name').fill('Blusa');
  await field('categoryId').selectOption('ropa');
  await field('price').fill('199.99');
  const initial = dialog.getByLabel('Existencias iniciales');
  assert.equal(await initial.inputValue(), '');
  await click('Guardar');
  assert.equal(await initial.evaluate((input) => input.validity.valueMissing), true);
  await initial.fill('0');
  await click('Guardar');
  await dialog.getByText('Registra al menos una unidad para dar de alta el producto.').waitFor();
  await dialog.getByLabel('Talla / medida').fill('M');
  await dialog.getByLabel('Color', { exact: true }).fill('Jade');
  await click('Agregar variante');
  await dialog.getByLabel('Talla / medida').last().fill('G');
  await initial.last().fill('1');
  await field('visible').check();
  await saved();
  await page.getByText('Blusa').waitFor();
  await storefront.getByRole('heading', { name: 'Blusa' }).getByRole('link').click();
  await storefront.getByText('G', { exact: true }).waitFor();
  assert.equal(await storefront.getByText('M · Jade', { exact: true }).count(), 0);
  await storefront.getByRole('link', { name: 'Volver al catálogo' }).click();
  await storefront.getByRole('searchbox', { name: 'Buscar productos' }).fill('Jade');
  await storefront.getByText('No encontramos productos para esta búsqueda.').waitFor();
  await click('Salir');
  await page.getByText('Continuar con Google').waitFor();
  await page.goto(url);
  assert.equal(await page.title(), 'Tienda LoVe');
  await page.getByText('Blusa').waitFor();
  console.log(
    'Catálogo, acceso, ventas, abonos, devoluciones, inventario, categorías, clientes y variantes correctos.',
  );
} finally {
  await browser.close();
}
