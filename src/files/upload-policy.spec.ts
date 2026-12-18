import { isImagePath, uploadTypeOf } from './upload-policy';

describe('upload-policy', () => {
  it.each(['foto.JPG', 'plano.png', 'contrato.pdf', 'lista.xlsx', 'video.mp4'])('permite %s', (name) => {
    expect(uploadTypeOf(name)).not.toBeNull();
  });

  it.each(['x.html', 'x.htm', 'x.svg', 'x.js', 'x.xml', 'x.exe', 'x.php', 'sin-extension', 'foto.png.html', ''])(
    'rechaza %s',
    (name) => {
      expect(uploadTypeOf(name)).toBeNull();
    },
  );

  it('fija el content-type por la extensión, no por lo que diga el cliente', () => {
    expect(uploadTypeOf('a.jpeg')).toEqual({ ext: 'jpeg', contentType: 'image/jpeg', isImage: true });
    expect(uploadTypeOf('a.pdf')?.isImage).toBe(false);
  });

  it('distingue imágenes para servirlas en línea', () => {
    expect(isImagePath('/app/uploads/a.webp')).toBe(true);
    expect(isImagePath('/app/uploads/a.svg')).toBe(false);
    expect(isImagePath('/app/uploads/a.html')).toBe(false);
  });
});
