const root = '/images/homepage-hero/';
const prefix = 'WhatsApp Image 2026-12-20 at 8.45.';

function image(file: string) {
  return root + encodeURIComponent(prefix + file + '.jpeg');
}

export const aboutMoveonPhoto = image('14 PM (1)');

// The new images already frame the vehicle on the right. The crop anchor
// protects the serving windows and signage when the viewport cuts the sides.
export const homepageSlides = [
  { src: image('16 PM'), focus: '84%' },
  { src: image('15 PM (2)'), focus: '93%' },
  { src: image('13 PM (1)'), focus: '89%' },
  { src: image('14 PM (3)'), focus: '80%' },
  { src: image('17 PM (1)'), focus: '88%' },
  { src: image('15 PM (1)'), focus: '92%' },
  { src: image('15 PM (3)'), focus: '90%' },
  { src: image('14 PM'), focus: '96%' },
  { src: image('13 PM (2)'), focus: '80%' },
  { src: image('17 PM'), focus: '89%' },
  { src: image('16 PM (1)'), focus: '80%' },
  { src: image('13 PM (3)'), focus: '90%' },
  { src: image('16 PM (2)'), focus: '85%' },
  { src: image('14 PM (2)'), focus: '65%' },
  { src: image('15 PM'), focus: '95%' },
  { src: image('13 PM'), focus: '79%' },
  { src: aboutMoveonPhoto, focus: '85%' },
];
