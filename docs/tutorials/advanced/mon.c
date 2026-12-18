#include <std.h>
#include <msg.h>
#include <defs.h>
#include <comdesc.h>

inherit MONSTER;

int do_it();

void create()
{
     ::create();
     set_name("wizard");
     set_id(({"wizard", "elderly wizard"}));
     set_short("Elderly Wizard");
     set_long(COMBINE(({"A pair of beady eyes stare at you, "
          "from of a face surrounded by a scraggly "
          "white beard and zany hair. This elderly man is "
          "dressed in a tatty black robe and hat which are "
          "covered in gaudy golden suns and stars. ",
        DAYCHANGE("He looks rather tired, and would "
             "probably be in bed, if it wasn't for your "
             "presence. ",
          "He looks rather fresh, as if he has just awoken. ",
          "The midday sun sends down a beam of light that "
             "illuminates the suns on his robe - a nice "
             "touch. ",
          "He looks slightly tired as dusk draws in. "),
        CLASSCHANGE(
        ([ "warmage" : "His face seems familiar, and you think "
              "that he might of been a mentor of yours in "
              "the past. ",
           "default" : "He appears rather sage-like. Probably "
              "one of those Warmages... " ]) ) }) ));
     set_race("human");
     set_level(10);
     set_gender("male");
     set_spells(({"do_it","burn","bolt"}));
     set_spell_chance(35);
     set_resistance("magic",50);
     add_action((:do_it:),"do_it");
}


int do_it()
{
     object ob;
     int damage;
     string name;
     return 0;
     
     damage = 10  + random(50);
     ob = query_current_attacker();

     if(!present(ob, environment(TO))) return 0;
     name = ob->query_cap_name();
     message(M_MYACTION,
       "The Wizard claps his hands together and yells "
       "out random words! A beam of light shoots towards "+name+
       " and strikes "+ob->query_objective()+"!",
            environment(TO), ({TO, ob}));
     message(M_OTHERACTION,
       "The Wizard claps his hands together and yells out "
       "random words at you! A beam of light shoots from "
       "his hands and strikes you! You scream in agony as "
       "powerful magic tears your insides to shreds!", ob);
     ob->hit_player("NULL", damage, ({"magic"}));
     return 1;     
}

