import { useEffect } from 'react';

interface SEOConfigProps {
  title: string;
  description: string;
  pagePath?: string;
}

export default function SEOConfig({ title, description, pagePath = '' }: SEOConfigProps) {
  useEffect(() => {
    const fullTitle = title.toLowerCase().includes('lions karate club pune')
      ? title
      : `${title} | Lions Karate Club Pune (LKCP)`;
    document.title = fullTitle;

    const baseUrl = 'https://lions-karate-club-pune.vercel.app';
    const canonicalUrl = `${baseUrl}${pagePath}`;

    const updateMetaTag = (name: string, content: string, isProperty = false) => {
      let element = document.querySelector(isProperty ? `meta[property="${name}"]` : `meta[name="${name}"]`);
      if (!element) {
        element = document.createElement('meta');
        if (isProperty) {
          element.setAttribute('property', name);
        } else {
          element.setAttribute('name', name);
        }
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };

    const ogImage = 'https://res.cloudinary.com/dlzdagymx/image/upload/q_auto,f_auto/v1781350157/WhatsApp_Image_2026-06-13_at_4.57.58_PM_mvcjyf.jpg';

    updateMetaTag('description', description);
    updateMetaTag(
      'keywords',
      'Lions Karate Club Pune, LKCP, Karate & Kickboxing Classes in Narhe Pune, Karate Classes Near Me, Karate Classes in Dhayari Pune, Manaji Nagar Karate, Bhumkar Nagar Karate, Martial Arts Pune, कराटे क्लासेस पुणे'
    );
    updateMetaTag('og:title', fullTitle, true);
    updateMetaTag('og:description', description, true);
    updateMetaTag('og:url', canonicalUrl, true);
    updateMetaTag('og:type', 'website', true);
    updateMetaTag('og:site_name', 'Lions Karate Club Pune (LKCP)', true);
    updateMetaTag('og:image', ogImage, true);
    updateMetaTag('twitter:card', 'summary_large_image');
    updateMetaTag('twitter:title', fullTitle);
    updateMetaTag('twitter:description', description);
    updateMetaTag('twitter:url', canonicalUrl);
    updateMetaTag('twitter:image', ogImage);

    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    const schemaId = 'json-ld-karate-dojo';
    let scriptElement = document.getElementById(schemaId) as HTMLScriptElement | null;
    if (!scriptElement) {
      scriptElement = document.createElement('script');
      scriptElement.id = schemaId;
      scriptElement.type = 'application/ld+json';
      document.head.appendChild(scriptElement);
    }

    const structuredData = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'SportsOrganization',
          '@id': 'https://lions-karate-club-pune.vercel.app/#organization',
          name: 'Lions Karate Club Pune',
          alternateName: 'LKCP',
          url: 'https://lions-karate-club-pune.vercel.app/',
          logo: 'https://res.cloudinary.com/dlzdagymx/image/upload/q_auto,f_auto/v1781350907/logo_new_bgwsw9.jpg',
          email: 'lionskarateclubpune@gmail.com',
          foundingDate: '2023',
          founder: {
            '@type': 'Person',
            name: 'Sensei Maruti Jadhav',
            jobTitle: 'Co-Founder & Head Coach (2nd Dan Black Belt)'
          }
        },
        {
          '@type': 'SportsActivityLocation',
          '@id': 'https://lions-karate-club-pune.vercel.app/#manaji-nagar',
          name: 'Lions Karate Club Pune - Manaji Nagar',
          url: 'https://lions-karate-club-pune.vercel.app/',
          image: 'https://res.cloudinary.com/dlzdagymx/image/upload/q_auto,f_auto/v1781350907/logo_new_bgwsw9.jpg',
          telephone: '+91-90496-88172',
          address: {
            '@type': 'PostalAddress',
            streetAddress: 'Ground Floor, Near Manajinagar Ganpati Mandir, Manaji Nagar, Narhe',
            addressLocality: 'Pune',
            addressRegion: 'MH',
            postalCode: '411041',
            addressCountry: 'IN'
          },
          areaServed: ['Narhe', 'Manaji Nagar', 'Ambegaon Budruk', 'Dhayari', 'Katraj', 'Vadgaon', 'Bhumkar Bridge', 'Jambulwadi'],
          openingHoursSpecification: [
            {
              '@type': 'OpeningHoursSpecification',
              dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
              opens: '17:00',
              closes: '20:00'
            }
          ],
          parentOrganization: {
            '@id': 'https://lions-karate-club-pune.vercel.app/#organization'
          }
        },
        {
          '@type': 'SportsActivityLocation',
          '@id': 'https://lions-karate-club-pune.vercel.app/#bhumkar-nagar',
          name: 'Lions Karate Club Pune - Bhumkar Nagar',
          url: 'https://lions-karate-club-pune.vercel.app/',
          image: 'https://res.cloudinary.com/dlzdagymx/image/upload/q_auto,f_auto/v1781350907/logo_new_bgwsw9.jpg',
          telephone: '+91-93097-64305',
          address: {
            '@type': 'PostalAddress',
            streetAddress: 'Vasundhara Pre Primary School Hall, Near Savtamali Mandir, Bhumkar Nagar, Mokarwadi, Narhe',
            addressLocality: 'Pune',
            addressRegion: 'MH',
            postalCode: '411041',
            addressCountry: 'IN'
          },
          openingHoursSpecification: [
            {
              '@type': 'OpeningHoursSpecification',
              dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
              opens: '17:00',
              closes: '20:00'
            }
          ],
          parentOrganization: {
            '@id': 'https://lions-karate-club-pune.vercel.app/#organization'
          }
        }
      ]
    };

    scriptElement.textContent = JSON.stringify(structuredData);

    const faqSchemaId = 'json-ld-karate-faq';
    let faqElement = document.getElementById(faqSchemaId) as HTMLScriptElement | null;
    if (!faqElement) {
      faqElement = document.createElement('script');
      faqElement.id = faqSchemaId;
      faqElement.type = 'application/ld+json';
      document.head.appendChild(faqElement);
    }

    const faqStructuredData = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'Which is the best karate class near Narhe, Dhayari, Ambegaon Pathar, or Katraj Bypass in Pune?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Lions Karate Club Pune operates 3 dedicated branches at Manaji Nagar (HQ, Vasundhara Pre-Primary School), Bhumkar Bridge, and Jambulwadi Lake View, serving Narhe, Dhayari, Ambegaon Pathar, and Katraj Bypass.'
          }
        },
        {
          '@type': 'Question',
          name: 'At what age can kids start Shotokan Karate at Lions Karate Club Pune?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Children can join starting at age 4 in our Little Tigers batch, progressing to Young Warriors (ages 8-14) and Elite Dojo (teens and adults 15+).'
          }
        },
        {
          '@type': 'Question',
          name: 'Do you offer a free trial class or Online 1-on-1 Karate training?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. Call or WhatsApp Sensei Maruti Jadhav at +91 90496 88172 to book a free in-person trial session or flexible Online 1-on-1 training.'
          }
        }
      ]
    };

    faqElement.textContent = JSON.stringify(faqStructuredData);
  }, [title, description, pagePath]);

  return null;
}
