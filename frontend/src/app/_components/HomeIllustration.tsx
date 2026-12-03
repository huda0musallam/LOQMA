import Image from 'next/image';

export function HomeIllustration() {
  return (
    <Image
      src="/assets/illustrations/levantine-meal.png"
      alt="طبق من الطعام الشامي مع خبز وخضار وزيتون"
      width={1368}
      height={912}
      priority
      sizes="(max-width: 767px) 100vw, (max-width: 1199px) 52vw, 640px"
    />
  );
}
