import type { Locale } from "@/i18n/config";

// Текст страницы «Конфиденциальность» (уведомление о персональных данных).
// Это черновик для практики, а не проверенный юристом документ: перед запуском
// компания должна подставить свои реквизиты и согласовать текст с юристом.
// {operator} и {bin} подставляются из OPERATOR в src/data/hotel.ts.

type Section = { title: string; text: string[] };

export const PRIVACY: Record<Locale, { title: string; updated: string; sections: Section[] }> = {
  ru: {
    title: "Конфиденциальность",
    updated: "Редакция от 11 декабря 2026 г.",
    sections: [
      {
        title: "Кто отвечает за данные",
        text: ["Собственник сайта и оператор персональных данных: {operator}, БИН {bin}."],
      },
      {
        title: "Что сайт собирает",
        text: [
          "Сайт не собирает и не хранит ваши имя, телефон, почту или даты поездки. На сайте нет регистрации, личного кабинета и формы, которая отправляет данные на наш сервер.",
          "Форма «Заявка на бронь» работает только в вашем браузере: когда вы нажимаете «Отправить в WhatsApp», телефон открывает WhatsApp с готовым текстом, и вы сами решаете, отправлять ли его.",
          "Сайт сохраняет в браузере одну техническую cookie NEXT_LOCALE — выбранный язык. Она не содержит сведений о вас.",
          "Хостинг сайта, как и любой веб-сервер, на короткое время записывает технические журналы: IP-адрес, тип браузера и открытую страницу. Мы не связываем их с вашим именем или телефоном.",
        ],
      },
      {
        title: "Когда вы пишете или звоните нам",
        text: [
          "Если вы пишете в WhatsApp или звоните, мы узнаём ваш номер телефона и то, что вы сообщили (имя, даты, число гостей). Эти данные мы используем только чтобы ответить вам и оформить бронирование, с вашего согласия, в соответствии с Законом Республики Казахстан «О персональных данных и их защите».",
          "Вы можете в любой момент отозвать согласие и попросить удалить ваши данные, написав или позвонив по контактам на главной странице.",
        ],
      },
    ],
  },
  kk: {
    title: "Құпиялылық",
    updated: "2026 жылғы 11 желтоқсандағы редакция.",
    sections: [
      {
        title: "Деректерге кім жауапты",
        text: ["Сайт иесі және дербес деректер операторы: {operator}, БСН {bin}."],
      },
      {
        title: "Сайт нені жинайды",
        text: [
          "Сайт сіздің атыңызды, телефоныңызды, поштаңызды немесе сапар күндерін жинамайды және сақтамайды. Сайтта тіркелу, жеке кабинет және деректерді біздің серверге жіберетін форма жоқ.",
          "«Брондауға өтінім» формасы тек сіздің браузеріңізде жұмыс істейді: «WhatsApp-қа жіберу» батырмасын басқанда, телефон дайын мәтінмен WhatsApp-ты ашады, ал жіберу-жібермеуді өзіңіз шешесіз.",
          "Сайт браузерде бір техникалық NEXT_LOCALE cookie файлын сақтайды — таңдалған тіл. Онда сіз туралы мәлімет жоқ.",
          "Сайт хостингі кез келген веб-сервер сияқты қысқа уақытқа техникалық журналдарды жазады: IP-мекенжай, браузер түрі және ашылған бет. Біз оларды атыңызбен немесе телефоныңызбен байланыстырмаймыз.",
        ],
      },
      {
        title: "Бізге жазғанда немесе қоңырау шалғанда",
        text: [
          "WhatsApp-қа жазсаңыз немесе қоңырау шалсаңыз, біз телефон нөміріңізді және хабарлағаныңызды (аты, күндер, қонақ саны) білеміз. Бұл деректерді тек сізге жауап беру және брондауды рәсімдеу үшін, сіздің келісіміңізбен, Қазақстан Республикасының «Дербес деректер және оларды қорғау туралы» Заңына сәйкес пайдаланамыз.",
          "Басты беттегі байланыс арқылы кез келген уақытта келісіміңізді кері қайтарып, деректеріңізді жоюды сұрай аласыз.",
        ],
      },
    ],
  },
  en: {
    title: "Privacy",
    updated: "Version of 11 December 2026.",
    sections: [
      {
        title: "Who is responsible for your data",
        text: ["Site owner and personal data operator: {operator}, BIN {bin}."],
      },
      {
        title: "What the site collects",
        text: [
          "The site does not collect or store your name, phone, email or travel dates. There is no sign-up, no personal account and no form that sends data to our server.",
          "The booking request form works only in your browser: when you press “Send via WhatsApp”, your phone opens WhatsApp with a ready message, and you decide whether to send it.",
          "The site keeps one technical cookie, NEXT_LOCALE, with your chosen language. It holds no information about you.",
          "Like any web server, the hosting briefly keeps technical logs: IP address, browser type and the page opened. We do not link them to your name or phone.",
        ],
      },
      {
        title: "When you message or call us",
        text: [
          "If you message us on WhatsApp or call, we learn your phone number and what you tell us (name, dates, number of guests). We use this only to reply and arrange your booking, with your consent, under the Law of the Republic of Kazakhstan on Personal Data and Their Protection.",
          "You can withdraw consent and ask us to delete your data at any time using the contacts on the home page.",
        ],
      },
    ],
  },
};
