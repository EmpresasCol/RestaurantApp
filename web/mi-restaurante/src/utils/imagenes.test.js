import { urlFoto } from './imagenes';

describe('urlFoto', () => {
  const original = process.env.REACT_APP_API_URL;
  afterEach(() => { process.env.REACT_APP_API_URL = original; });

  test('con la API en el mismo origen la ruta queda igual', () => {
    process.env.REACT_APP_API_URL = '/api';
    expect(urlFoto('/api/imagenes/abc.jpg')).toBe('/api/imagenes/abc.jpg');
  });

  test('con la API en otro servidor la foto se pide a ese servidor', () => {
    process.env.REACT_APP_API_URL = 'https://api.qpro.test/api';
    expect(urlFoto('/api/imagenes/abc.jpg')).toBe('https://api.qpro.test/api/imagenes/abc.jpg');
  });

  test('data URI, URL completa y vacío no cambian', () => {
    expect(urlFoto('data:image/jpeg;base64,AA==')).toBe('data:image/jpeg;base64,AA==');
    expect(urlFoto('https://cdn.test/a.jpg')).toBe('https://cdn.test/a.jpg');
    expect(urlFoto('')).toBe('');
  });
});
