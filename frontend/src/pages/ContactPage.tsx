import { useState } from 'react';
import { ArrowDown, ArrowRight, Check, Hammer, Mail, MapPin, MessageCircle, Phone, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDirectory } from '../services/directory';
import { choices } from '../../../shared/enquiries';
import { EnquiryForm } from '../components/EnquiryForm';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { SectionCurve } from '../components/SectionCurve';
import { useLocationContext } from '../context/locationContextStore';
import { homepageSlides } from '../data/homepageImages';
import './contact.css';

const topics = [
  { label: 'Rent a vehicle', icon: Truck, copy: 'Find the right kitchen for your next chapter.' },
  { label: 'Build with Moveon', icon: Hammer, copy: 'Bring your own kitchen-on-wheels idea to life.' },
  { label: 'List my vehicle', icon: MapPin, copy: 'Give your food truck, cart, or trailer a new opportunity.' },
  { label: 'Plan an event', icon: MessageCircle, copy: 'Bring something different to your next gathering.' },
];

export function ContactPage() {
  const dir = useDirectory();
  const { selectedCity, serviceCities } = useLocationContext();
  const [contactCity, setContactCity] = useState('');
  const [topic, setTopic] = useState(choices.topic[0]);
  const managedCities = serviceCities.map((city) => city.name);
  const cityOptions = [...managedCities, 'Other / not listed'];
  const currentCity = cityOptions.includes(contactCity) ? contactCity
    : managedCities.includes(selectedCity) ? selectedCity : managedCities[0] ?? 'Other / not listed';
  const phone = dir?.contact.phone?.trim();
  const whatsapp = dir?.contact.whatsapp?.replace(/\D/g, '');
  const email = dir?.contact.email?.trim();
  const address = dir?.contact.address?.trim();

  return <div className="moveon-contact min-h-screen bg-surface-low font-body text-on-surface antialiased">
    <Navbar activeSection="contact" />
    <main>
      <section className="contact-wrap contact-hero" aria-labelledby="contact-title">
        <div>
          <p className="contact-eyebrow"><span /> A conversation is a good start</p>
          <h1 id="contact-title">Big idea?<br />Small question?<br /><span>Let's talk Moveon.</span></h1>
          <p className="contact-intro">Your next food-business chapter could start right here.</p>
          <p className="contact-body">A rental for your first venture. A kitchen built around your menu. A vehicle ready for its next opportunity. Tell us what you have in mind.</p>
          <a href="#contact-enquiry" className="contact-button">Start a conversation <ArrowDown size={17} /></a>
        </div>
        <figure className="contact-hero-photo">
          <img src={homepageSlides[2].src} alt="Bora Barista coffee cart with a branded serving counter, from the Moveon collection" width={976} height={538} fetchPriority="high" />
          <figcaption><MessageCircle size={21} strokeWidth={1.5} aria-hidden="true" /><div><strong>Every venture starts somewhere.</strong><span>Tell us where you want to go.</span></div><ArrowRight size={20} aria-hidden="true" /></figcaption>
        </figure>
      </section>
      <section id="contact-enquiry" className="contact-wrap contact-workspace" aria-labelledby="enquiry-title">
        <aside className="contact-aside">
          <p className="contact-eyebrow">One team. Plenty of possibilities.</p>
          <h2 className="contact-heading">What brings<br />you to Moveon?</h2>
          <p className="contact-body">Pick your starting point. We'll take it from there.</p>
          <div className="contact-topics" role="group" aria-label="Choose your enquiry topic">
            {topics.map(({ label, icon: Icon, copy }, index) => <button type="button" key={label} aria-pressed={topic === choices.topic[index]}
              className={topic === choices.topic[index] ? 'is-selected' : ''} onClick={() => setTopic(choices.topic[index])}>
              <span className="contact-topic-icon"><Icon size={20} strokeWidth={1.5} /></span><span><strong>{label}</strong><small>{copy}</small></span>
              {topic === choices.topic[index] ? <Check size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
            </button>)}
          </div>
          <div className="contact-direct">
            <h3>Prefer to reach us directly?</h3>
            {!dir && <p className="contact-body">Send your enquiry using the form. Our contact details will appear here when available.</p>}
            {phone && <a href={'tel:' + phone.replace(/[^+\d]/g, '')}><Phone size={17} /><span><small>Give us a call</small><strong>{phone}</strong></span><ArrowRight size={15} /></a>}
            {email && <a href={'mailto:' + encodeURIComponent(email)}><Mail size={17} /><span><small>Write to us</small><strong>{email}</strong></span><ArrowRight size={15} /></a>}
            {whatsapp && <a href={'https://wa.me/' + whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} /><span><small>Chat on WhatsApp</small><strong>Message Moveon</strong></span><ArrowRight size={15} /></a>}
            {address && <div className="contact-address"><MapPin size={18} /><span>{address}</span></div>}
            {dir && !phone && !email && !whatsapp && !address && <p className="contact-body">The enquiry form is the best way to reach our team.</p>}
            {dir?.content.Contact?.text && <p className="contact-managed-copy">{dir.content.Contact.text}</p>}
          </div>
        </aside>
        <div className="contact-form-card">
          <div className="contact-form-heading"><span className="contact-form-number" aria-hidden="true">01 / SAY HELLO</span><h2 id="enquiry-title">Tell us about your plans.</h2><p className="contact-body">Share a few details so we can point you in the right direction.</p><p className="contact-required">Fields marked * are required.</p></div>
          <EnquiryForm source="contact" label="Send my enquiry" className="contact-enquiry-form">
            <label><span>Your name *</span><input type="text" name="name" required maxLength={150} autoComplete="name" placeholder="Full name" /></label>
            <label><span>Phone number *</span><input type="tel" name="phone" required maxLength={20} autoComplete="tel" placeholder="Your mobile number" /></label>
            <label><span>Email address <small>(optional)</small></span><input type="email" name="email" maxLength={150} autoComplete="email" placeholder="you@yourbusiness.com" /></label>
            <label><span>City / location *</span><select name="city" required value={currentCity} onChange={(event) => setContactCity(event.target.value)}>{cityOptions.map((city) => <option key={city}>{city}</option>)}</select></label>
            <label className="contact-full"><span>What can we help with?</span><select name="topic" value={topic} onChange={(event) => setTopic(event.target.value)}>{choices.topic.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label className="contact-full"><span>Your plans *</span><textarea name="message" required rows={5} maxLength={2000} placeholder={currentCity === 'Other / not listed' ? 'Tell us your city, what you need, and any dates you have in mind.' : `Tell us what you need in ${currentCity}, your dates, and anything else we should know.`} /><small>Already in touch? Include your enquiry or booking reference.</small></label>
          </EnquiryForm>
        </div>
      </section>
      {dir?.content.FAQ?.text && <section className="contact-wrap contact-faq" aria-labelledby="contact-faq-title"><p className="contact-eyebrow">A few helpful details</p><h2 id="contact-faq-title" className="contact-heading">Before you get in touch.</h2><details><summary>Frequently asked questions</summary><p>{dir.content.FAQ.text}</p></details></section>}
      <section className="contact-bottom" aria-labelledby="contact-bottom-title"><SectionCurve /><div className="contact-wrap contact-bottom-content"><div><p className="contact-eyebrow">While you're here</p><h2 id="contact-bottom-title">Your next idea<br />might be on wheels.</h2><p>Explore the possibilities before we talk.</p></div><div className="contact-next-links"><Link to="/browse"><Truck size={23} strokeWidth={1.4} /><span><strong>Explore rentals</strong><small>Food trucks, carts &amp; trailers</small></span><ArrowRight size={20} /></Link><Link to="/list-vehicle"><MapPin size={23} strokeWidth={1.4} /><span><strong>List your vehicle</strong><small>Make room for your next opportunity</small></span><ArrowRight size={20} /></Link></div></div><SectionCurve inverted /></section>
    </main>
    <Footer variant="full" />
  </div>;
}
