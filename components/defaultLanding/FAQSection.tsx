import { useTranslation } from 'next-i18next';
import { Card } from 'react-daisyui';
import faqs from './data/faq.json';

const FAQSection = () => {
  const { t } = useTranslation('common');
  return (
    <section className="py-12">
      <div className="flex flex-col justify-center space-y-6">
        <h2 className="text-center text-4xl font-bold normal-case">
          {t('frequently-asked')}
        </h2>
        <p className="mx-auto max-w-2xl text-center text-xl text-base-content/70">
          {t('nexa-faq-description')}
        </p>
        <div className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-3">
          {faqs.map((faq, index) => (
            <Card key={index} className="border-none">
              <Card.Body className="border border-base-300 bg-base-100">
                <Card.Title tag="h2">
                  {t(`nexa-faq-${index + 1}-question`)}
                </Card.Title>
                <p className="text-base-content/70">
                  {t(`nexa-faq-${index + 1}-answer`)}
                </p>
              </Card.Body>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FAQSection;
