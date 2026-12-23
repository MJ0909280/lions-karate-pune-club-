import { useEffect, useState } from 'react';
import {
  CANONICAL_AREAS_SERVED,
  CANONICAL_BASE_URL,
  CANONICAL_BRANCHES,
  CANONICAL_EMAIL,
  CANONICAL_HOME_FAQS,
  CANONICAL_LOGO_URL,
  CANONICAL_OG_IMAGE_URL,
  CANONICAL_PRIMARY_PHONE,
  LocalFAQItem
} from '../seoData';
import { DEFAULT_PARENT_REVIEWS, PARENT_REVIEWS_UPDATED_EVENT, ParentReview } from '../types';

interface SEOConfigProps {
  title: string;
  description: string;
  pagePath?: string;
  faqs?: LocalFAQItem[];
  reviews?: ParentReview[];
}

export default function SEOConfig({
  title,
  description,
  pagePath = '/',
  faqs,
  reviews
}: SEOConfigProps) {
  const [liveReviews, setLiveReviews] = useState<ParentReview[]>(
    () => reviews || DEFAULT_PARENT_REVIEWS
  );

  useEffect(() => {
    if (reviews && reviews.length > 0) {
      setLiveReviews(reviews);
    }
  }, [reviews]);

  useEffect(() => {
    const syncFromWindow = () => {
      const w = window as unknown as { __lkcpPublishedReviews?: ParentReview[] };
      if (Array.isArray(w.__lkcpPublishedReviews) && w.__lkcpPublishedReviews.length > 0) {
        setLiveReviews(w.__lkcpPublishedReviews);
      }
    };
    syncFromWindow();
    window.addEventListener(PARENT_REVIEWS_UPDATED_EVENT, syncFromWindow);
    return () => window.removeEventListener(PARENT_REVIEWS_UPDATED_EVENT, syncFromWindow);
  }, []);

  useEffect(() => {
    const fullTitle = title.toLowerCase().includes('lions karate club pune')
      ? title
      : `${title} | Lions Karate Club Pune (LKCP)`;
    document.title = fullTitle;

    const cleanPath =
      pagePath === '' || pagePath === '/'
        ? '/'
        : pagePath.startsWith('/') || pagePath.startsWith('#')
        ? pagePath
        : `/${pagePath}`;
    const canonicalUrl = cleanPath.startsWith('#')
      ? `${CANONICAL_BASE_URL}/`
      : `${CANONICAL_BASE_URL}${cleanPath}`;

    const updateMetaTag = (name: string, content: string, isProperty = false) => {
      let element = document.querySelector(
        isProperty ? `meta[property="${name}"]` : `meta[name="${name}"]`
      );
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

    updateMetaTag('description', description);
    updateMetaTag(
      'keywords',
      'Lions Karate Club Pune, LKCP, Karate & Kickboxing Classes in Narhe Pune, Karate Classes Near Me, Karate Classes in Dhayari Pune, Karate Classes Ambegaon Pathar, Katraj Bypass Karate, Manaji Nagar Karate, Bhumkar Bridge Karate, Jambulwadi Karate, Martial Arts Pune, कराटे क्लासेस पुणे'
    );
    updateMetaTag('og:title', fullTitle, true);
    updateMetaTag('og:description', description, true);
    updateMetaTag('og:url', canonicalUrl, true);
    updateMetaTag('og:type', 'website', true);
    updateMetaTag('og:site_name', 'Lions Karate Club Pune (LKCP)', true);
    updateMetaTag('og:image', CANONICAL_OG_IMAGE_URL, true);
    updateMetaTag('twitter:card', 'summary_large_image');
    updateMetaTag('twitter:title', fullTitle);
    updateMetaTag('twitter:description', description);
    updateMetaTag('twitter:url', canonicalUrl);
    updateMetaTag('twitter:image', CANONICAL_OG_IMAGE_URL);

    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    // Clean up any legacy duplicate FAQ scripts so only one unified graph exists
    document.getElementById('json-ld-karate-faq')?.remove();
    document.getElementById('json-ld-faq-page')?.remove();

    const schemaId = 'json-ld-karate-dojo';
    let scriptElement = document.getElementById(schemaId) as HTMLScriptElement | null;
    if (!scriptElement) {
      scriptElement = document.createElement('script');
      scriptElement.id = schemaId;
      scriptElement.type = 'application/ld+json';
      document.head.appendChild(scriptElement);
    }

    const activeReviews = liveReviews.filter((r) => r.isPublished !== false);
    const reviewCount = activeReviews.length || 3;
    const avgRating =
      activeReviews.length > 0
        ? (
            activeReviews.reduce((sum, item) => sum + (Number(item.rating) || 5), 0) /
            activeReviews.length
          ).toFixed(1)
        : '5.0';

    const activeFaqs = faqs && faqs.length > 0 ? faqs : CANONICAL_HOME_FAQS;

    const structuredData = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'SportsOrganization',
          '@id': `${CANONICAL_BASE_URL}/#organization`,
          name: 'Lions Karate Club Pune',
          alternateName: 'LKCP',
          url: `${CANONICAL_BASE_URL}/`,
          logo: CANONICAL_LOGO_URL,
          email: CANONICAL_EMAIL,
          telephone: CANONICAL_PRIMARY_PHONE,
          foundingDate: '2023',
          founder: {
            '@type': 'Person',
            name: 'Sensei Maruti Jadhav',
            jobTitle: 'Co-Founder & Head Coach (2nd Dan Black Belt)'
          },
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: avgRating,
            reviewCount: String(reviewCount),
            bestRating: '5',
            worstRating: '1'
          },
          review: activeReviews.slice(0, 6).map((rev) => ({
            '@type': 'Review',
            author: {
              '@type': 'Person',
              name: rev.authorName
            },
            reviewRating: {
              '@type': 'Rating',
              ratingValue: String(rev.rating || 5),
              bestRating: '5',
              worstRating: '1'
            },
            reviewBody: rev.reviewText
          }))
        },
        ...CANONICAL_BRANCHES.map((branch) => ({
          '@type': 'SportsActivityLocation',
          '@id': `${CANONICAL_BASE_URL}/#${branch.id}`,
          name: branch.name,
          url: canonicalUrl,
          hasMap: branch.hasMap,
          image: CANONICAL_LOGO_URL,
          telephone: branch.schemaTelephone,
          email: CANONICAL_EMAIL,
          address: {
            '@type': 'PostalAddress',
            streetAddress: branch.streetAddress,
            addressLocality: 'Pune',
            addressRegion: 'MH',
            postalCode: '411041',
            addressCountry: 'IN'
          },
          geo: {
            '@type': 'GeoCoordinates',
            latitude: branch.latitude,
            longitude: branch.longitude
          },
          areaServed: CANONICAL_AREAS_SERVED,
          openingHoursSpecification: [
            {
              '@type': 'OpeningHoursSpecification',
              dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
              opens: '17:00',
              closes: '21:30'
            }
          ],
          parentOrganization: {
            '@id': `${CANONICAL_BASE_URL}/#organization`
          }
        })),
        {
          '@type': 'FAQPage',
          '@id': `${canonicalUrl}#faq`,
          mainEntity: activeFaqs.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.a
            }
          }))
        }
      ]
    };

    scriptElement.textContent = JSON.stringify(structuredData);
  }, [title, description, pagePath, faqs, liveReviews]);

  return null;
}
